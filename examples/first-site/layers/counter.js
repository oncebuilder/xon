var counter = xon.data('counter', { clicks: 0 });
function addOne() { counter.clicks++; }
xon.use(addOne);
