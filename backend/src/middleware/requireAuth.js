export function createRequireAuth(client) {
  return async function requireAuth(req, res, next) {
    const authorization = req.headers.authorization;

    if (typeof authorization !== "string") {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const match = /^Bearer +(\S+)$/i.exec(authorization);

    if (!match) {
      return res.status(401).json({
        message: "Invalid authorization header",
      });
    }

    const token = match[1];

    let result;

    try {
      result = await client.auth.getUser(token);
    } catch {
      return res.status(503).json({
        message: "Authentication service unavailable",
      });
    }

    if (result?.error) {
      const status = result.error.status;

      if (
        status === 400 ||
        status === 401 ||
        status === 403 ||
        result.error.name === "AuthSessionMissingError"
      ) {
        return res.status(401).json({
          message: "Invalid or expired access token",
        });
      }

      return res.status(503).json({
        message: "Authentication service unavailable",
      });
    }

    const user = result?.data?.user;

    if (typeof user?.id !== "string" || !user.id.trim()) {
      return res.status(401).json({
        message: "Invalid user identity",
      });
    }

    req.auth = {
      userId: user.id,
    };

    return next();
  };
}
