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
      secure: process.env.NODE_ENV === 'production', // Secure cookies in production (HTTPS)
      maxAge: sessionTtl,
      sameSite: 'lax'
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
        // Normalize email input
        const normalizedEmail = email?.trim().toLowerCase();
        const user = await storage.getAuthorizedUserByEmail(normalizedEmail);
        if (!user) {
          console.log(`🔍 Login attempt for ${normalizedEmail} - user not found`);
          return done(null, false, { message: 'Email not found' });
        }

        if (!user.hashedPassword) {
          return done(null, false, { message: 'Please set up your password first' });
        }

        if (!user.isActive) {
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
    // Build absolute callback URL for Google OAuth
    // Priority: GOOGLE_OAUTH_CALLBACK_DOMAIN (production) > REPLIT_DEV_DOMAIN > localhost
    const host = process.env.GOOGLE_OAUTH_CALLBACK_DOMAIN || process.env.REPLIT_DEV_DOMAIN || 'localhost:5000';
    const protocol = (process.env.GOOGLE_OAUTH_CALLBACK_DOMAIN || process.env.REPLIT_DEV_DOMAIN) ? 'https' : 'http';
    const callbackURL = `${protocol}://${host}/api/auth/google/callback`;
    
    console.log(`🔐 Google OAuth callback URL: ${callbackURL}`);
    
    passport.use(new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: callbackURL
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value?.trim().toLowerCase();
          if (!email) {
            return done(null, false, { message: 'No email found in Google profile' });
          }

          // Check if user exists in authorized users
          let user = await storage.getAuthorizedUserByEmail(email);
          
          if (!user) {
            return done(null, false, { message: 'Email not authorized' });
          }

          if (!user.isActive) {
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


}

export const isAuthenticated: RequestHandler = async (req: any, res, next) => {
  // Skip authentication for batch-lookup endpoint to allow SKU summary to work
  if (req.path === '/api/products/batch-lookup') {
    return next();
  }
  
  // Check if user is authenticated via passport OR has a valid session
  const isPassportAuth = req.isAuthenticated && req.isAuthenticated();
  const hasSessionUser = req.session && req.session.passport && req.session.passport.user;
  
  // Authentication debugging - enable only if needed for troubleshooting
  if (req.path.includes('/api/invoices/create')) {
    console.log('AUTH DEBUG for invoice creation:', { 
      path: req.path,
      isAuthenticated: isPassportAuth, 
      hasUser: !!req.user, 
      hasSession: !!req.session,
      hasSessionUser: hasSessionUser,
      sessionUserId: req.session?.passport?.user,
      cookies: req.headers.cookie,
      sessionData: req.session ? 'exists' : 'missing'
    });
  }
  
  // If user is authenticated via passport, allow
  if (isPassportAuth && req.user) {
    return next();
  }
  
  // If user has a session but passport didn't populate req.user, try to load it
  if (hasSessionUser && !req.user) {
    try {
      const userId = req.session.passport.user;
      const users = await storage.getAuthorizedUsers();
      const user = users.find(u => u.id === userId);
      if (user) {
        req.user = user;
        return next();
      }
    } catch (error) {
      console.error('Error loading user from session:', error);
    }
  }
  
  res.status(401).json({ message: "Unauthorized" });
};