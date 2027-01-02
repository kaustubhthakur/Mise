
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const http = require("http");

const authrouter = require("./routes/auth");
const userrouter = require("./routes/users");
const warehouserouter = require('./routes/warehouse')
const storeRoutes = require("./routes/stores");
const warehouseRoutes = require("./routes/warehouse");
const shelfrouter = require('./routes/shelfs')
const subshelfrouter = require('./routes/subshelfs')
const boxrouter = require('./routes/boxes')
const salerouter = require('./routes/sale')
const moverouter = require('./routes/move')
const PORT = process.env.PORT || 8081;

const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);

app.use(express.json());
app.use(cookieParser());

app.use("/stores", storeRoutes);
app.use("/warehouses", warehouseRoutes);
app.use("/auth", authrouter);
app.use("/users", userrouter);
app.use("/warehouse",warehouserouter);
app.use("/shelfs",shelfrouter)
app.use("/subshelf",subshelfrouter);
app.use("/boxes",boxrouter);
app.use("/sales", salerouter);
app.use("/move", moverouter);

const server = http.createServer(app);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}...`);
});
