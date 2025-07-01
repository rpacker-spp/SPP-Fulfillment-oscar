import session from "express-session";
import type { Express, RequestHandler } from "express";
import connectPg from "connect-pg-simple";
import { storage } from "./storage";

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
      secure: true,
      maxAge: sessionTtl,
    },
  });
}

// Get user info from Replit Auth headers
function getUserFromHeaders(req: any) {
  const userId = req.headers['x-replit-user-id'];
  const userName = req.headers['x-replit-user-name'];
  const userEmail = req.headers['x-replit-user-email'];
  const userProfileUrl = req.headers['x-replit-user-profile-image'];
  const userRoles = req.headers['x-replit-user-roles'];
  
  if (!userId) return null;
  
  return {
    id: userId,
    name: userName,
    email: userEmail,
    profileImageUrl: userProfileUrl,
    roles: userRoles ? userRoles.split(',') : [],
  };
}

export async function setupAuth(app: Express) {
  app.set("trust proxy", 1);
  app.use(getSession());

  // Auth login endpoint - redirect to Replit's OIDC auth
  app.get("/api/login", async (req, res) => {
    if (process.env.NODE_ENV === 'development') {
      // For development, simulate successful auth by setting session
      const mockUser = {
        id: '44439819',
        name: 'Roy Packer',
        email: 'rpacker@gmail.com',
        profileImageUrl: null,
        roles: []
      };
      (req.session as any).user = mockUser;
      
      // Upsert mock user to database
      await storage.upsertUser({
        id: mockUser.id,
        email: mockUser.email,
        firstName: 'Roy',
        lastName: 'Packer',
        profileImageUrl: mockUser.profileImageUrl,
      });
      
      res.redirect('/');
    } else {
      // For deployed domains, use proper OIDC flow
      const clientId = process.env.REPL_ID;
      const redirectUri = `https://${req.get('host')}/api/callback`;
      const scope = 'openid email profile';
      const state = Math.random().toString(36).substring(2); // Simple state for CSRF protection
      
      // Store state in session for verification
      (req.session as any).authState = state;
      
      const authUrl = `https://replit.com/oidc/authorize?` +
        `client_id=${encodeURIComponent(clientId!)}&` +
        `response_type=code&` +
        `scope=${encodeURIComponent(scope)}&` +
        `redirect_uri=${encodeURIComponent(redirectUri)}&` +
        `state=${encodeURIComponent(state)}`;
      
      res.redirect(authUrl);
    }
  });

  // Auth callback endpoint
  app.get("/api/callback", async (req, res) => {
    if (process.env.NODE_ENV === 'development') {
      // Development mode - user already authenticated in login endpoint
      res.redirect("/");
      return;
    }
    
    try {
      const { code, state } = req.query;
      
      // Verify state for CSRF protection
      if (!state || state !== (req.session as any).authState) {
        return res.status(400).json({ error: 'Invalid state parameter' });
      }
      
      if (!code) {
        return res.status(400).json({ error: 'Authorization code not provided' });
      }
      
      const clientId = process.env.REPL_ID;
      const redirectUri = `https://${req.get('host')}/api/callback`;
      
      // Exchange authorization code for access token
      const tokenResponse = await fetch('https://replit.com/oidc/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: code as string,
          redirect_uri: redirectUri,
          client_id: clientId!,
        }),
      });
      
      if (!tokenResponse.ok) {
        console.error('Token exchange failed:', await tokenResponse.text());
        return res.status(500).json({ error: 'Failed to exchange authorization code' });
      }
      
      const tokenData = await tokenResponse.json();
      const { access_token, id_token } = tokenData;
      
      if (!id_token) {
        return res.status(500).json({ error: 'ID token not received' });
      }
      
      // Decode ID token (simple base64 decode - in production, verify signature)
      const tokenParts = id_token.split('.');
      const payload = JSON.parse(Buffer.from(tokenParts[1], 'base64').toString());
      
      const user = {
        id: payload.sub,
        name: payload.name || '',
        email: payload.email || '',
        profileImageUrl: payload.profile_image_url || null,
        roles: []
      };
      
      // Store user session
      (req.session as any).user = user;
      
      // Upsert user to database
      await storage.upsertUser({
        id: user.id,
        email: user.email || null,
        firstName: payload.first_name || (user.name ? user.name.split(' ')[0] : null),
        lastName: payload.last_name || (user.name ? user.name.split(' ').slice(1).join(' ') : null),
        profileImageUrl: user.profileImageUrl,
      });
      
      // Clear auth state
      delete (req.session as any).authState;
      
      res.redirect("/");
    } catch (error) {
      console.error('OAuth callback error:', error);
      res.status(500).json({ error: 'Authentication failed' });
    }
  });

  // Auth logout endpoint
  app.get("/api/logout", (req, res) => {
    req.session.destroy(() => {
      if (process.env.NODE_ENV === 'development') {
        res.redirect("/");
      } else {
        // For deployed domains, redirect to Replit logout
        const clientId = process.env.REPL_ID;
        const postLogoutRedirectUri = `https://${req.get('host')}`;
        const logoutUrl = `https://replit.com/oidc/logout?` +
          `client_id=${encodeURIComponent(clientId!)}&` +
          `post_logout_redirect_uri=${encodeURIComponent(postLogoutRedirectUri)}`;
        res.redirect(logoutUrl);
      }
    });
  });
}

export const isAuthenticated: RequestHandler = async (req: any, res, next) => {
  // Check session first
  if (req.session?.user) {
    req.user = req.session.user;
    return next();
  }

  // Check Replit Auth headers
  const user = getUserFromHeaders(req);
  if (user) {
    // Store in session for future requests
    req.session.user = user;
    req.user = user;
    
    // Upsert user to database
    await storage.upsertUser({
      id: user.id,
      email: user.email || null,
      firstName: user.name ? user.name.split(' ')[0] : null,
      lastName: user.name ? user.name.split(' ').slice(1).join(' ') : null,
      profileImageUrl: user.profileImageUrl || null,
    });
    
    return next();
  }

  res.status(401).json({ message: "Unauthorized" });
};