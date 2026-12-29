// The fee calculator: the table is already there with a $100 sale; this redoes
// it for the visitor's own price, best first. Nothing is sent anywhere.
(function () {
  var form = document.getElementById('fees');
  var body = document.querySelector('table.calc tbody');
  var rows = Array.prototype.slice.call(body.children);
  var money = function (cents) {
    return (cents < 0 ? '-$' : '$') + (Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  var read = function (name) {
    var n = parseFloat(form.elements[name].value);
    return n >= 0 && isFinite(n) ? n : null;
  };
  var apply = function () {
    var price = read('price');
    var cost = read('cost');
    var own = read('own');
    var ownRow = body.querySelector('tr.own');
    ownRow.hidden = own === null || own > 100;
    ownRow.dataset.rate = ownRow.hidden ? 0 : own / 100;
    Array.prototype.forEach.call(document.querySelectorAll('table.calc .profit'), function (cell) { cell.hidden = cost === null; });
    rows.forEach(function (row) {
      var from = parseFloat(row.dataset.from);
      var rate = parseFloat(price >= from ? row.dataset.high : row.dataset.rate);
      row.cents = price === null ? null : Math.round(price * 100 * (1 - rate));
      row.querySelector('.fee').textContent = Math.round(rate * 1000) / 10 + '%';
      row.querySelector('.get').textContent = row.cents === null ? '–' : money(row.cents);
      row.querySelector('td.profit').textContent = row.cents === null || cost === null ? '–' : money(row.cents - Math.round(cost * 100));
    });
    rows.slice().sort(function (a, b) { return b.cents - a.cents; }).forEach(function (row) { body.appendChild(row); });
  };
  form.addEventListener('input', apply);
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.hidden = false;
  apply();
})();
