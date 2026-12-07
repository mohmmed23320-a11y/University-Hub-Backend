const departmentGroups = {
  chemistry: ["chemistry", "كيمياء", "كمياء"],
  physics: ["physics", "فيزياء"],
  biology: ["biology", "أحياء", "احياء"],
  mathematics: ["mathematics", "رياضيات"],
};

const academicYearGroups = {
  "first year": [
    "first year", "السنة الأولى", "السنه الاولى",
    "الأولى", "الاولى", "الفرقة الأولى",
    "الفرقة الاولى", "اولى", "أولى",
  ],
  "second year": [
    "second year", "السنة الثانية", "السنه الثانيه",
    "التانية", "الثانية", "التانيه",
    "الفرقة الثانية", "الفرقة التانية", "تانية", "ثانية",
  ],
  "third year": [
    "third year", "السنة الثالثة", "السنه الثالثه",
    "التالته", "الثالثة", "الثالثه",
    "الفرقة الثالثة", "الفرقة التالته", "تالتة", "ثالثة",
  ],
  "fourth year": [
    "fourth year", "السنة الرابعة", "السنه الرابعه",
    "الرابعة", "الرابعه", "الفرقة الرابعة", "رابعة", "رابعه",
  ],
};

const semesterGroups = {
  First: [
    "first", "first semester", "الترم الأول", "الترم الاول",
    "الفصل الأول", "الفصل الاول",
  ],
  Second: [
    "second", "second semester", "الترم الثاني", "الترم التاني",
    "الفصل الثاني", "الفصل التاني",
  ],
  Summer: ["summer", "summer semester", "الترم الصيفي", "الفصل الصيفي"],
};

const cleanText = (value) => {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ");
};

const normalizeValue = (value, groups) => {
  const cleanedValue = cleanText(value);
  if (!cleanedValue) return "";

  for (const [canonicalValue, aliases] of Object.entries(groups)) {
    if ([canonicalValue, ...aliases].some((item) => cleanText(item) === cleanedValue)) {
      return canonicalValue;
    }
  }

  return cleanedValue;
};

// Returns stored-value variants so MongoDB can filter legacy Arabic/English values.
const getEquivalentValues = (value, groups) => {
  const normalized = normalizeValue(value, groups);
  if (!normalized) return [];

  const matchingGroup = Object.entries(groups).find(([canonical, aliases]) =>
    [canonical, ...aliases].some((item) => cleanText(item) === cleanText(normalized))
  );

  if (!matchingGroup) return [value];

  const values = [matchingGroup[0], ...matchingGroup[1]];
  const expanded = values.flatMap((item) => {
    const variants = [item];
    if (/^[a-z\s]+$/i.test(item)) {
      variants.push(item.toLowerCase(), item.toUpperCase());
      variants.push(item.replace(/\b\w/g, (char) => char.toUpperCase()));
    }
    return variants;
  });

  return [...new Set(expanded)];
};

const normalizeDepartment = (value) => normalizeValue(value, departmentGroups);
const normalizeAcademicYear = (value) => normalizeValue(value, academicYearGroups);
const normalizeSemester = (value) => normalizeValue(value, semesterGroups);

const getDepartmentValues = (value) => getEquivalentValues(value, departmentGroups);
const getAcademicYearValues = (value) => getEquivalentValues(value, academicYearGroups);
const getSemesterValues = (value) => getEquivalentValues(value, semesterGroups);

module.exports = {
  cleanText,
  normalizeValue,
  normalizeDepartment,
  normalizeAcademicYear,
  normalizeSemester,
  getDepartmentValues,
  getAcademicYearValues,
  getSemesterValues,
};
