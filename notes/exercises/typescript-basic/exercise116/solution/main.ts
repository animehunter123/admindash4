class Counter {
    count: number = 0;

    increment(): void {
        this.count += 1;
    }

    label(): string {
        return `count: ${this.count}`;
    }
}

const counter = new Counter();
counter.increment();
counter.increment();
console.log(counter.label());
