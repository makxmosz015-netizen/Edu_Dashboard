// =========================================================
// subject-lists.js - the subjects each class level starts with
//
// Based on the subjects approved by NERDC (revised list released
// by the Federal Government in September 2025).
//
// HOW IT WORKS: when a teacher opens a NEW report card, it starts with
// the list for that student's class. The teacher then DELETES the
// subjects the school does not offer (or that the student does not take).
// A "Use this class's subject list" button on the card loads the list again.
//
// TO CHANGE A LIST: add or remove lines inside the [ ] below.
// Every line is a subject name in quotes, followed by a comma.
// =========================================================
window.SUBJECT_LISTS = {

  // ---- NURSERY (anything that is not JSS, SS or Primary) ----
  // NERDC publishes no subject list for nursery, so this is a common
  // starter list. Change it to match what your school teaches.
  nursery: [
    "Number Work",
    "Letter Work",
    "Rhymes and Songs",
    "Social Habits",
    "Health Habits",
    "Basic Science",
    "Creative Arts",
    "Handwriting",
    "Computer Studies"
  ],

  // ---- PRIMARY 1 - 3 ----
  primaryLower: [
    "English Studies",
    "Mathematics",
    "Nigerian Language",
    "Basic Science",
    "Physical and Health Education",
    "Christian Religious Studies",
    "Islamic Studies",
    "Nigerian History",
    "Social and Citizenship Studies",
    "Cultural and Creative Arts",
    "Arabic Language"
  ],

  // ---- PRIMARY 4 - 6 ----
  primaryUpper: [
    "English Studies",
    "Mathematics",
    "Nigerian Language",
    "Basic Science and Technology",
    "Physical and Health Education",
    "Basic Digital Literacy",
    "Christian Religious Studies",
    "Islamic Studies",
    "Nigerian History",
    "Social and Citizenship Studies",
    "Cultural and Creative Arts",
    "Pre-vocational Studies",
    "French",
    "Arabic Language"
  ],

  // ---- JUNIOR SECONDARY (JSS 1 - 3) ----
  junior: [
    "English Studies",
    "Mathematics",
    "Nigerian Language",
    "Intermediate Science",
    "Physical and Health Education",
    "Digital Technologies",
    "Christian Religious Studies",
    "Islamic Studies",
    "Nigerian History",
    "Social and Citizenship Studies",
    "Cultural and Creative Arts",
    "Business Studies",
    "French",
    "Arabic Language",
    // Trade subjects (a student takes ONE)
    "Solar Photovoltaic Installation and Maintenance",
    "Fashion Design and Garment Making",
    "Livestock Farming",
    "Beauty and Cosmetology",
    "Computer Hardware and GSM Repairs",
    "Horticulture and Crop Production"
  ],

  // ---- SENIOR SECONDARY (SS 1 - 3): every approved subject ----
  senior: [
    // Compulsory
    "English Language",
    "General Mathematics",
    "Citizenship and Heritage Studies",
    "Digital Technologies",
    // Trade subjects (a student takes ONE)
    "Solar Photovoltaic Installation and Maintenance",
    "Fashion Design and Garment Making",
    "Livestock Farming",
    "Beauty and Cosmetology",
    "Computer Hardware and GSM Repairs",
    "Horticulture and Crop Production",
    // Science
    "Biology",
    "Chemistry",
    "Physics",
    "Agriculture",
    "Further Mathematics",
    "Physical Education",
    "Health Education",
    "Foods and Nutrition",
    "Geography",
    "Technical Drawing",
    // Humanities
    "Nigerian History",
    "Government",
    "Christian Religious Studies",
    "Islamic Studies",
    "Nigerian Language",
    "French",
    "Arabic",
    "Visual Arts",
    "Music",
    "Literature in English",
    "Home Management",
    "Catering Craft",
    // Business
    "Business (Accounting)",
    "Commerce",
    "Marketing",
    "Economics"
  ]
};
