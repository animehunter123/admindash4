"use strict";
const config = { title: "admindash4", port: 3000, fast: true };
const { title, port } = config;
console.log(`${title} on ${port}`);
const updated = { ...config, port: 8080 };
console.log(`copy port: ${updated.port}, original port: ${config.port}`);
