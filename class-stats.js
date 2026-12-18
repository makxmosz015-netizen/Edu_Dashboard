// =========================================================
// class-stats.js
// The maths for class results. No Firebase in here, just numbers.
//
// For every subject it works out, for the whole class:
//   - Class Average : the mean of everyone's Total Score
//   - Position      : rank by Total Score (1st = highest, ties share a rank)
//   - T Score       : 50 + 10 x (score - class average) / spread
//                     (50 = exactly average; every 10 points = one "spread")
// For every student overall:
//   - Position      : rank by the student's average
//   - No. in Class  : number of students in the class
//   - Class Average : the mean of all the students' averages
// =========================================================

// 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 11 -> "11th", 21 -> "21st"
export function ordinal(number) {
  const lastTwo = number % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return number + "th";

  const last = number % 10;
  if (last === 1) return number + "st";
  if (last === 2) return number + "nd";
  if (last === 3) return number + "rd";
  return number + "th";
}

// Text from a box -> number (or null when the box is empty / not a number)
function toNumber(text) {
  if (text === undefined || text === null) return null;
  if (String(text).trim() === "") return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

// Round to 1 decimal place
function round1(number) {
  return Math.round(number * 10) / 10;
}

// Mean and spread (standard deviation) of a list of numbers
function summarise(values) {
  const mean = values.reduce(function (sum, value) {
    return sum + value;
  }, 0) / values.length;

  const variance = values.reduce(function (sum, value) {
    return sum + (value - mean) * (value - mean);
  }, 0) / values.length;

  return { mean: mean, sd: Math.sqrt(variance) };
}

// Position of a value in a list: 1 + how many are higher
function rank(value, values) {
  return 1 + values.filter(function (other) {
    return other > value;
  }).length;
}

// cards: [{ id, data }]   (data = the saved report card)
// classSize: number of students in the class (optional)
// Returns: [{ id, subjects, info }]  with the new numbers filled in
export function calculateClassResults(cards, classSize) {
  // 1. Collect every student's total for each subject
  const totalsBySubject = {};

  cards.forEach(function (card) {
    (card.data.subjects || []).forEach(function (subject) {
      const total = toNumber(subject.total);
      if (total === null) return;
      if (!totalsBySubject[subject.name]) totalsBySubject[subject.name] = [];
      totalsBySubject[subject.name].push(total);
    });
  });

  // 2. Mean and spread for each subject
  const subjectStats = {};
  Object.keys(totalsBySubject).forEach(function (name) {
    const values = totalsBySubject[name];
    const summary = summarise(values);
    subjectStats[name] = { values: values, mean: summary.mean, sd: summary.sd };
  });

  // 3. Every student's overall average, and the class average
  const averages = [];
  cards.forEach(function (card) {
    const average = toNumber((card.data.info || {})["student-average"]);
    if (average !== null) averages.push(average);
  });
  const classAverage = averages.length ? round1(summarise(averages).mean) : null;

  // 4. Build the new numbers for each card
  return cards.map(function (card) {
    const subjects = (card.data.subjects || []).map(function (subject) {
      const total = toNumber(subject.total);
      if (total === null) return Object.assign({}, subject); // no score: leave alone

      const stats = subjectStats[subject.name];
      const tScore = stats.sd > 0
        ? 50 + (10 * (total - stats.mean)) / stats.sd
        : 50; // everyone scored the same

      return Object.assign({}, subject, {
        classAverage: String(round1(stats.mean)),
        tScore: String(round1(tScore)),
        position: ordinal(rank(total, stats.values))
      });
    });

    const info = Object.assign({}, card.data.info);
    info["no-in-class"] = String(classSize || cards.length);
    if (classAverage !== null) info["class-average"] = String(classAverage);

    const ownAverage = toNumber(info["student-average"]);
    if (ownAverage !== null) info.position = ordinal(rank(ownAverage, averages));

    return { id: card.id, subjects: subjects, info: info };
  });
}
  
