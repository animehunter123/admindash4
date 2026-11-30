"use strict";
class Counter {
    constructor() {
        this.count = 0;
    }
    increment() {
        this.count += 1;
    }
    label() {
        return `count: ${this.count}`;
    }
}
const counter = new Counter();
counter.increment();
counter.increment();
console.log(counter.label());
