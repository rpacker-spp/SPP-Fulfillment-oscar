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
        // For production deployments without Replit Auth, redirect to simple login page
        res.redirect('/login-simple');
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

  // Simple login page for production deployments
  app.get("/login-simple", (req, res) => {
    const error = req.query.error;
    let errorMessage = '';
    
    if (error === 'unauthorized') {
      errorMessage = '<div class="error">Email address not authorized. Please contact your administrator.</div>';
    } else if (error === 'email-required') {
      errorMessage = '<div class="error">Please enter your email address.</div>';
    } else if (error === 'user-not-found') {
      errorMessage = '<div class="error">User account not found. Please contact your administrator.</div>';
    }

    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>SuperPharmacyPlus - Login</title>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          body { 
            font-family: Arial, sans-serif; 
            margin: 0; 
            padding: 20px; 
            background: #f5f5f5;
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
          }
          .login-container { 
            background: white;
            padding: 40px;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            max-width: 400px;
            width: 100%;
          }
          h1 { color: #333; text-align: center; margin-bottom: 30px; }
          .form-group { margin-bottom: 20px; }
          label { display: block; margin-bottom: 5px; color: #555; }
          input { 
            width: 100%; 
            padding: 12px; 
            border: 1px solid #ddd; 
            border-radius: 4px; 
            box-sizing: border-box;
            font-size: 16px;
          }
          .button { 
            width: 100%;
            background: #007bff; 
            color: white; 
            padding: 12px; 
            border: none; 
            border-radius: 4px; 
            cursor: pointer;
            font-size: 16px;
          }
          .button:hover { background: #0056b3; }
          .error { 
            color: #dc3545; 
            background: #f8d7da; 
            border: 1px solid #f5c6cb; 
            padding: 10px; 
            border-radius: 4px; 
            margin-bottom: 20px; 
            font-size: 14px;
          }
          .info { color: #6c757d; font-size: 14px; margin-top: 20px; text-align: center; }
        </style>
      </head>
      <body>
        <div class="login-container">
          <h1>SuperPharmacyPlus</h1>
          ${errorMessage}
          <form action="/api/login-simple" method="POST">
            <div class="form-group">
              <label for="email">Email Address:</label>
              <input type="email" id="email" name="email" required>
            </div>
            <button type="submit" class="button">Sign In</button>
          </form>
          <div class="info">
            Enter your authorized email address to access the warehouse system.
          </div>
        </div>
      </body>
      </html>
    `);
  });

  // Handle simple login form submission
  app.post("/api/login-simple", async (req, res) => {
    const { email } = req.body;
    
    if (!email) {
      return res.redirect('/login-simple?error=email-required');
    }

    // Check if email is authorized
    const isAuthorized = await storage.isEmailAuthorized(email);
    if (!isAuthorized) {
      return res.redirect('/login-simple?error=unauthorized');
    }

    // Create user session
    const authorizedUser = await storage.getAuthorizedUserByEmail(email);
    if (authorizedUser) {
      const user = {
        id: authorizedUser.id.toString(),
        name: authorizedUser.name || email,
        email: authorizedUser.email,
        profileImageUrl: null,
        roles: [authorizedUser.role]
      };

      (req.session as any).user = user;

      // Upsert to main users table
      const nameParts = (authorizedUser.name || email).split(' ');
      await storage.upsertUser({
        id: user.id,
        email: user.email,
        firstName: nameParts[0] || null,
        lastName: nameParts.slice(1).join(' ') || null,
        profileImageUrl: null,
      });

      res.redirect('/');
    } else {
      res.redirect('/login-simple?error=user-not-found');
    }
  });

  // Auth logout endpoint  
  app.get("/api/logout", (req, res) => {
    req.session.destroy(() => {
      res.redirect("/");
    });
  });
}

export const isAuthenticated: RequestHandler = async (req: any, res, next) => {
  // Check session first (works in all environments)
  if (req.session?.user) {
    req.user = req.session.user;
    return next();
  }

  // Check for Replit auth headers (if available)
  const headerUser = getUserFromHeaders(req);
  if (headerUser) {
    req.user = headerUser;
    
    // Store in session for future requests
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

  // For production deployments without Replit Auth, use email-based login
  if (process.env.NODE_ENV !== 'development') {
    return res.status(401).json({ 
      message: "Unauthorized",
      loginRequired: true
    });
  }

  res.status(401).json({ message: "Unauthorized" });
};