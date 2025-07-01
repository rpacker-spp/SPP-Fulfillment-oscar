import session from "express-session";
import type { Express, RequestHandler } from "express";
import connectPg from "connect-pg-simple";
import { storage } from "./storage";

// Check if we're on a Replit deployment
function isReplitDeployment(req: any): boolean {
  const host = req.get('host') || '';
  return host.includes('.replit.app') || host.includes('.repl.co');
}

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
      // For production, log debug info and check if already authenticated
      console.log('Login attempt - Headers:', {
        userId: req.headers['x-replit-user-id'],
        userName: req.headers['x-replit-user-name'],
        userEmail: req.headers['x-replit-user-email'],
        host: req.get('host'),
        replId: process.env.REPL_ID
      });
      
      // Check if user is already authenticated via headers
      const user = getUserFromHeaders(req);
      if (user) {
        // User is already authenticated, store in session and redirect
        (req.session as any).user = user;
        await storage.upsertUser({
          id: user.id,
          email: user.email || null,
          firstName: user.name ? user.name.split(' ')[0] : null,
          lastName: user.name ? user.name.split(' ').slice(1).join(' ') : null,
          profileImageUrl: user.profileImageUrl || null,
        });
        res.redirect('/');
      } else {
        // Need to authenticate - for Replit deployments, enable auth tab
        const baseUrl = `${req.protocol}://${req.get('host')}`;
        
        // For .replit.app domains, we need to enable Replit Auth
        if (req.get('host')?.includes('.replit.app')) {
          // Send HTML page that triggers Replit Auth
          res.send(`
            <!DOCTYPE html>
            <html>
            <head>
              <title>Authentication Required</title>
              <style>
                body { font-family: Arial, sans-serif; text-align: center; padding: 50px; }
                .auth-container { max-width: 400px; margin: 0 auto; }
                .button { 
                  background: #007bff; color: white; padding: 10px 20px; 
                  border: none; border-radius: 5px; cursor: pointer; 
                  text-decoration: none; display: inline-block; 
                }
              </style>
            </head>
            <body>
              <div class="auth-container">
                <h2>Authentication Required</h2>
                <p>Please sign in to access the SuperPharmacyPlus warehouse system.</p>
                <p>For Replit deployments, please enable the "Replit Auth" tab in your deployment settings.</p>
                <a href="/" class="button">Return to Home</a>
              </div>
            </body>
            </html>
          `);
        } else {
          // For other domains, redirect to Replit login
          res.redirect(`https://replit.com/login?goto=${encodeURIComponent(baseUrl)}`);
        }
      }
    }
  });

  // Auth callback endpoint
  app.get("/api/callback", async (req, res) => {
    if (process.env.NODE_ENV === 'development') {
      // Development mode - redirect to home
      res.redirect("/");
      return;
    }
    
    // Check if Replit provided auth headers after authentication
    const user = getUserFromHeaders(req);
    if (user) {
      // Store user in session for subsequent requests
      (req.session as any).user = user;
      
      // Upsert user to database
      await storage.upsertUser({
        id: user.id,
        email: user.email || null,
        firstName: user.name ? user.name.split(' ')[0] : null,
        lastName: user.name ? user.name.split(' ').slice(1).join(' ') : null,
        profileImageUrl: user.profileImageUrl || null,
      });
      
      res.redirect("/");
    } else {
      // No auth headers found, redirect back to login
      res.redirect("/api/login");
    }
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
  // Development mode - use session-based auth
  if (process.env.NODE_ENV === 'development') {
    if (req.session?.user) {
      req.user = req.session.user;
      return next();
    }
    return res.status(401).json({ message: "Unauthorized" });
  }

  // Production mode - check for Replit auth headers first
  const headerUser = getUserFromHeaders(req);
  if (headerUser) {
    req.user = headerUser;
    
    // Store in session for consistency
    (req.session as any).user = headerUser;
    
    // Upsert user to database
    await storage.upsertUser({
      id: headerUser.id,
      email: headerUser.email || null,
      firstName: headerUser.name ? headerUser.name.split(' ')[0] : null,
      lastName: headerUser.name ? headerUser.name.split(' ').slice(1).join(' ') : null,
      profileImageUrl: headerUser.profileImageUrl || null,
    });
    
    return next();
  }

  // Fallback to session-based auth
  if (req.session?.user) {
    req.user = req.session.user;
    return next();
  }

  // Log the headers for debugging purposes on deployments
  if (process.env.NODE_ENV !== 'development') {
    console.log('Auth check failed - Available headers:', {
      userId: req.headers['x-replit-user-id'],
      userName: req.headers['x-replit-user-name'], 
      userEmail: req.headers['x-replit-user-email'],
      host: req.get('host'),
      replId: process.env.REPL_ID
    });
  }

  res.status(401).json({ 
    message: "Unauthorized",
    hint: isReplitDeployment(req) ? "Enable Replit Auth in deployment settings" : "Please sign in"
  });
};