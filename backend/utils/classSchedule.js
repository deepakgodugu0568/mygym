function getClassStartDate(gymClass) {
  if (!gymClass?.date || !gymClass?.startTime) return null;
  const [year, month, day] = new Date(gymClass.date).toISOString().slice(0, 10).split('-').map(Number);
  const [hours, minutes] = String(gymClass.startTime).split(':').map(Number);
  if (![year, month, day, hours, minutes].every(Number.isFinite)) return null;
  return new Date(year, month - 1, day, hours, minutes);
}

function isClassUpcoming(gymClass, now = new Date()) {
  const startDate = getClassStartDate(gymClass);
  return startDate ? startDate > now : false;
}

module.exports = { getClassStartDate, isClassUpcoming };
