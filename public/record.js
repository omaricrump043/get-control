const output = document.querySelector('#demo-count');
const meter = document.querySelector('#demo-meter');
const startingCount = 7;
let count = startingCount;

function render() {
    const scale = Math.max(10, Math.ceil(count / 10) * 10);
    const filled = Math.round(count / scale * 10);
    output.value = count;
    meter.setAttribute('aria-valuenow', count);
    meter.setAttribute('aria-valuemax', scale);
    meter.replaceChildren(...Array.from({length:10}, (_,index) => {
        const segment = document.createElement('span');
        segment.classList.toggle('lit', index < filled);
        return segment;
    }));
}

document.querySelector('#demo-add').addEventListener('click', () => {
    count = Math.min(count + 1, 9999);
    render();
});
document.querySelector('#demo-reset').addEventListener('click', () => {
    count = startingCount;
    render();
});
render();
