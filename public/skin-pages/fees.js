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
      // A fee that is a range gets a second line, and is sorted by the worse end.
      var max = parseFloat(row.dataset.max);
      var least = price === null || !max ? null : Math.round(price * 100 * (1 - max));
      row.sortBy = least === null ? row.cents : least;
      var percent = function (r) { return Math.round(r * 1000) / 10 + '%'; };
      var result = function (cents) { return cents === null || cost === null ? '–' : money(cents - Math.round(cost * 100)); };
      var fill = function (cell, first, second) {
        cell.textContent = first;
        if (!second) return;
        var line = document.createElement('small');
        line.textContent = second;
        cell.appendChild(line);
      };
      fill(row.querySelector('.fee'), percent(rate), max && 'up to ' + percent(max));
      row.querySelector('.get').textContent = row.cents === null ? '–' : money(row.cents);
      var low = row.querySelector('.least');
      if (low) low.textContent = least === null ? '' : 'down to ' + money(least);
      fill(row.querySelector('td.profit'), result(row.cents), least !== null && cost !== null && 'down to ' + result(least));
    });
    rows.slice().sort(function (a, b) { return b.sortBy - a.sortBy || b.cents - a.cents; }).forEach(function (row) { body.appendChild(row); });
  };
  form.addEventListener('input', apply);
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.hidden = false;
  apply();
})();
