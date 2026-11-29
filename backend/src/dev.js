import express from "express";
import menuRouter from "./menu.routes.js";

const app = express();
app.use("/api/vendors", menuRouter);

app.listen(3000, () => {
  console.log("Localhost backend running");
});
