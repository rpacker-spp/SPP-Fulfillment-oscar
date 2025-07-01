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

  // Auth login endpoint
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
      // For deployed domains, Replit handles auth automatically
      // Just redirect to home - auth headers will be present if user is authenticated
      res.redirect('/');
    }
  });

  // Auth callback endpoint (simplified for Replit deployments)
  app.get("/api/callback", async (req, res) => {
    // For deployed environments, Replit handles auth automatically
    // Just redirect to home
    res.redirect("/");
  });

  // Auth logout endpoint  
  app.get("/api/logout", (req, res) => {
    req.session.destroy(() => {
      // For both development and production, just redirect to home
      // Replit will handle the logout process automatically in deployed environments
      res.redirect("/");
    });
  });
}

export const isAuthenticated: RequestHandler = async (req: any, res, next) => {
  // In production/deployed environments, Replit automatically provides auth headers
  if (process.env.NODE_ENV !== 'development') {
    const user = getUserFromHeaders(req);
    if (user) {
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
  }

  // Check session for development mode or fallback
  if (req.session?.user) {
    req.user = req.session.user;
    return next();
  }

  res.status(401).json({ message: "Unauthorized" });
};