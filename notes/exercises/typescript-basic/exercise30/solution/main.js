"use strict";
// name: string = the parameter type. : string after the parens
// = the return type. Both are checked by the compiler.
function greet(name) {
    return `Hello, ${name}!`;
}
function add(a, b) {
    return a + b;
}
// An arrow function: the same idea, shorter. Common in frontend code.
const double = (n) => n * 2;
console.log(greet("Lock"));
console.log(add(2, 3));
console.log(double(21));
// add("2", 3); // ERROR at compile time: "2" is not a number.
// In plain JavaScript that line would run and print "23".
