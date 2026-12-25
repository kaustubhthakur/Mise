const jwt = require("jsonwebtoken");

const verifyToken = (requiredRole = null) => {
  return (req, res, next) => {
    try {
      let token = req.cookies?.access_token;

      if (!token && req.headers.authorization) {
        const [scheme, credentials] =
          req.headers.authorization.split(" ");

        if (scheme === "Bearer") {
          token = credentials;
        }
      }

      if (!token) {
        if (!requiredRole) {
          req.user = null;
          return next();
        }

        return res.status(401).json({
          error: "Authentication required"
        });
      }

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET
      );

      req.user = decoded;

      if (requiredRole && req.user.role !== requiredRole) {
        return res.status(403).json({
          error: "Access denied. Insufficient permissions."
        });
      }

      next();

    } catch (err) {
      return res.status(401).json({
        error: "Invalid or expired session"
      });
    }
  };
};

module.exports = verifyToken;