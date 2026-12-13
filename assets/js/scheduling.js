(function () {
  'use strict';

  // Existing preference windows, not opening hours or appointment inventory.
  const windows = [
    { id: 'morning', label: 'Morning', hours: '9:00 AM – 12:00 PM', endHour: 12, icon: 'sunrise' },
    { id: 'afternoon', label: 'Afternoon', hours: '12:00 PM – 4:00 PM', endHour: 16, icon: 'sun' },
    { id: 'evening', label: 'Evening', hours: '4:00 PM – 8:00 PM', endHour: 20, icon: 'sunset' }
  ];
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23'
  });
  const full = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', dateStyle: 'full' });
  const weekday = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'short' });
  const month = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', month: 'short' });

  function indiaTime(instant = new Date()) {
    const part = Object.fromEntries(clock.formatToParts(instant).map(p => [p.type, p.value]));
    return { today: [part.year, part.month, part.day].join('-'), hour: Number(part.hour) };
  }

  function remaining(key, now = indiaTime()) {
    if (!key || key < now.today) return [];
    return windows.filter(slot => key > now.today || now.hour < slot.endHour);
  }

  function days(now = indiaTime()) {
    // Carry the Indian calendar date in UTC so device time and DST cannot shift it.
    const day = new Date(now.today + 'T00:00:00Z');
    return Array.from({ length: 7 }, (_, index) => {
      const key = day.toISOString().slice(0, 10);
      const ended = remaining(key, now).length === 0;
      const option = {
        key, ended, full: full.format(day), weekday: weekday.format(day),
        day: day.getUTCDate(), month: month.format(day),
        label: index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : ''
      };
      day.setUTCDate(day.getUTCDate() + 1);
      return option;
    });
  }

  function watch(refresh) {
    function period() {
      const now = indiaTime();
      return now.today + '/' + remaining(now.today, now).length;
    }
    let last = period();
    function check() {
      const next = period();
      if (next !== last) {
        last = next;
        refresh();
      }
    }
    function tick() {
      check();
      setTimeout(tick, 60000 - Date.now() % 60000);
    }
    tick();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('focus', check);
    return check;
  }

  window.PureLeeSchedule = { indiaTime, days, remaining, windows, watch };
}());
