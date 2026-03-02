import type { Request, Response, NextFunction } from "express";
import { storage } from "../storage";

export function requirePermission(permission: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const currentUserEmail = req.user?.email;
      if (!currentUserEmail) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      const currentUser = await storage.getAuthorizedUserByEmail(currentUserEmail);
      if (!currentUser) {
        return res.status(403).json({ message: "Access denied" });
      }

      const hasPermission = await storage.userHasPermission(currentUser.id, permission);
      if (!hasPermission) {
        return res.status(403).json({ message: `Permission required: ${permission}` });
      }

      next();
    } catch (error) {
      console.error("Permission check error:", error);
      return res.status(500).json({ message: "Internal server error" });
    }
  };
}
