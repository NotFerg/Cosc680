import cors from "cors";
import express from "express";
import menuRouter from "./menu.routes.js";
import orderRouter from "./order.routes.js";

const app = express();
const frontendOrigin = process.env.FRONTEND_ORIGIN;

if (frontendOrigin) {
  app.use(cors({ origin: frontendOrigin }));
}

app.get("/api/health", (_request, response) => response.json({ status: "ok" }));

app.use("/api/vendors", menuRouter);

app.use("/api/orders", express.json(), orderRouter);

app.listen(3000, () => {
  console.log("Localhost backend running");
});
