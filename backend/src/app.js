import cors from "cors";
import express from "express";
import menuRouter from "./menu.routes.js";
import staffMenuRouter from "./staff-menu.routes.js";
import staffOrdersRouter from "./staff-orders.routes.js";
import orderRouter from "./order.routes.js";
import vendorProfileRouter from "./vendor-profile.routes.js";
import vendorStatusRouter from "./vendor-status.routes.js";

const app = express();
const frontendOrigin = process.env.FRONTEND_ORIGIN;

if (frontendOrigin) {
  app.use(cors({ origin: frontendOrigin }));
}

app.get("/api/health", (_request, response) => response.json({ status: "ok" }));

app.use("/api/vendors", menuRouter);
app.use("/api/vendors", staffMenuRouter);
app.use("/api/vendors", staffOrdersRouter);
app.use("/api/vendors", vendorProfileRouter);
app.use("/api/vendors", vendorStatusRouter);

app.use("/api/orders", express.json(), orderRouter);

// app.use("/api/vendors", staffOrdersRouter);
// app.use("/api/orders", orderRouter);

// app.use("/api/vendors", staffOrdersRouter);
// app.use("/api/orders", orderRouter);

export default app;
