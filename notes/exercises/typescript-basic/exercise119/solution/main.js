"use strict";
const now = new Date();
console.log(now.toLocaleDateString());
console.log(now.toLocaleTimeString());
const future = new Date(now.getTime() + 30 * 86400000);
const daysLeft = Math.floor((future.getTime() - now.getTime()) / 86400000);
console.log(`days left: ${daysLeft}`);
