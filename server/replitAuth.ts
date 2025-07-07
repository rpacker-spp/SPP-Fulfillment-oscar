import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import session from "express-session";
import type { Express, RequestHandler } from "express";
import connectPg from "connect-pg-simple";
import { storage } from "./storage";
import { verifyPassword } from "./auth-utils";

export function getSession() {
  const sessionTtl = 7 * 24 * 60 * 60 * 1000; // 1 week
  const pgStore = connectPg(session);
  const sessionStore = new pgStore({
    conString: process.env.DATABASE_URL,
    createTableIfMissing: false,
    ttl: sessionTtl,
    tableName: "sessions",
  });
  return session({
    secret: process.env.SESSION_SECRET!,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: sessionTtl,
    },
  });
}

export async function setupAuth(app: Express) {
  app.set("trust proxy", 1);
  app.use(getSession());
  app.use(passport.initialize());
  app.use(passport.session());

  // Configure Local Strategy (email/password)
  passport.use(new LocalStrategy(
    {
      usernameField: 'email',
      passwordField: 'password'
    },
    async (email, password, done) => {
      try {
        const user = await storage.getAuthorizedUserByEmail(email);
        if (!user) {
          return done(null, false, { message: 'Email not found' });
        }

        if (!user.hashedPassword) {
          return done(null, false, { message: 'Please set up your password first' });
        }

        if (user.isActive !== 'true') {
          return done(null, false, { message: 'Account is inactive' });
        }

        const isValid = await verifyPassword(password, user.hashedPassword);
        if (!isValid) {
          return done(null, false, { message: 'Incorrect password' });
        }

        return done(null, user);
      } catch (error) {
        return done(error);
      }
    }
  ));

  // Configure Google OAuth Strategy
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    // Use dynamic callback URL based on current domain
    const getCallbackURL = (req: any) => {
      const protocol = req.get('x-forwarded-proto') || req.protocol || 'https';
      const host = req.get('host');
      return `${protocol}://${host}/api/auth/google/callback`;
    };
    
    passport.use(new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: "/api/auth/google/callback" // This will be overridden dynamically
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value;
          if (!email) {
            return done(null, false, { message: 'No email found in Google profile' });
          }

          // Check if user exists in authorized users
          let user = await storage.getAuthorizedUserByEmail(email);
          
          if (!user) {
            return done(null, false, { message: 'Email not authorized' });
          }

          if (user.isActive !== 'true') {
            return done(null, false, { message: 'Account is inactive' });
          }

          // Update user with Google info if not already set
          if (!user.googleId) {
            user = await storage.updateAuthorizedUser(user.id, {
              googleId: profile.id,
              profilePicture: profile.photos?.[0]?.value,
              name: user.name || profile.displayName
            });
          }

          return done(null, user);
        } catch (error) {
          return done(error);
        }
      }
    ));
  }

  // Passport serialization
  passport.serializeUser((user: any, done) => {
    done(null, user.id);
  });

  passport.deserializeUser(async (id: number, done) => {
    try {
      const users = await storage.getAuthorizedUsers();
      const user = users.find(u => u.id === id);
      if (user) {
        done(null, user);
      } else {
        done(null, false);
      }
    } catch (error) {
      console.error('Error deserializing user:', error);
      done(null, false);
    }
  });

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const authorizedUser = req.user;
      
      // Convert to User format for frontend
      const userId = authorizedUser.id.toString();
      const user = {
        id: userId,
        email: authorizedUser.email,
        firstName: authorizedUser.name ? authorizedUser.name.split(' ')[0] : null,
        lastName: authorizedUser.name ? authorizedUser.name.split(' ').slice(1).join(' ') : null,
        profileImageUrl: authorizedUser.profilePicture || null,
        createdAt: authorizedUser.createdAt,
        updatedAt: new Date()
      };

      // Upsert to main users table for consistency
      await storage.upsertUser(user);
      
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Local login route
  app.post('/api/auth/login', (req, res, next) => {
    passport.authenticate('local', (err: any, user: any, info: any) => {
      if (err) {
        return res.status(500).json({ message: 'Authentication error' });
      }
      if (!user) {
        return res.status(401).json({ message: info?.message || 'Authentication failed' });
      }
      
      req.logIn(user, (err) => {
        if (err) {
          return res.status(500).json({ message: 'Login error' });
        }
        return res.json({ message: 'Login successful', user: { email: user.email, name: user.name } });
      });
    })(req, res, next);
  });

  // Change password route
  app.post('/api/auth/change-password', isAuthenticated, async (req: any, res) => {
    try {
      const { currentPassword, newPassword } = req.body;
      const userId = req.user.id;

      if (!currentPassword || !newPassword) {
        return res.status(400).json({ message: 'Current password and new password are required' });
      }

      // Get current user from authorized users
      const user = await storage.getAuthorizedUsers().then(users => 
        users.find(u => u.id === userId)
      );

      if (!user || !user.hashedPassword) {
        return res.status(400).json({ message: 'User not found or no password set' });
      }

      // Verify current password
      const { verifyPassword, hashPassword } = await import('./auth-utils');
      const isCurrentPasswordValid = await verifyPassword(currentPassword, user.hashedPassword);
      
      if (!isCurrentPasswordValid) {
        return res.status(400).json({ message: 'Current password is incorrect' });
      }

      // Hash new password
      const hashedNewPassword = await hashPassword(newPassword);

      // Update password
      await storage.updateAuthorizedUser(userId, {
        hashedPassword: hashedNewPassword,
      });

      res.json({ message: 'Password changed successfully' });
    } catch (error) {
      console.error('Error changing password:', error);
      res.status(500).json({ message: 'Failed to change password' });
    }
  });

  // Google OAuth routes
  app.get('/api/auth/google',
    passport.authenticate('google', { scope: ['profile', 'email'] })
  );

  app.get('/api/auth/google/callback',
    passport.authenticate('google', { failureRedirect: '/login?error=auth_failed' }),
    (req, res) => {
      res.redirect('/');
    }
  );

  // Legacy login endpoint (for backward compatibility)
  app.get("/api/login", (req, res) => {
    res.redirect('/login');
  });

  // Logout endpoint
  app.post("/api/auth/logout", (req, res) => {
    req.logout(() => {
      req.session.destroy(() => {
        res.json({ message: 'Logged out successfully' });
      });
    });
  });

  // Legacy logout endpoint
  app.get("/api/logout", (req, res) => {
    req.logout(() => {
      req.session.destroy(() => {
        res.redirect("/");
      });
    });
  });
}

export const isAuthenticated: RequestHandler = async (req: any, res, next) => {
  if (req.isAuthenticated && req.isAuthenticated() && req.user) {
    return next();
  }
  
  res.status(401).json({ message: "Unauthorized" });
};