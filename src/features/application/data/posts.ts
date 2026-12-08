export type PostGroup = 'tech' | 'medical' | 'hf' | 'nontech' | 'it' | 'driver';
export type LicenceCategory = 'B1' | 'B2' | 'ATC' | 'B1/B2';

export type Post = {
  label: string;
  seats: number;
  group: PostGroup;
  bps: number;
  skill: string;
  eduText: string;
  eduOptions: readonly string[];
  exp: number;
  expAlt: number;
  expText: string;
  licCat?: LicenceCategory;
  licence?: boolean;
  typing?: number;
  typingMax?: number;
  shorthand?: number;
};

export const posts = {
  'tech-supt': {
    label: "Technical Superintendent (BPS-15)",
    seats: 1,
    group: "tech",
    bps: 15,
    skill: "Aviation knowledge test",
    eduText: "Pre-Engineering (2nd Class / Grade C), or DAE Aerospace",
    eduOptions: ["Pre-Engineering (2nd Class / Grade C)","DAE Aerospace","DAE Avionics","Equivalent or Above","Bachelor","Master","Others — specify"],
    exp: 7,
    expAlt: 3,
    expText: "7 years aviation maintenance / engineering, OR 3 years aircraft investigation",
    licCat: "B1",
  },
  'tech-sup-ops': {
    label: "Technical Supervisor (Ops Investigator) (BPS-13)",
    seats: 1,
    group: "tech",
    bps: 13,
    skill: "Aviation knowledge test",
    eduText: "Pre-Engineering (2nd Class / Grade C), or DAE Aerospace",
    eduOptions: ["Pre-Engineering (2nd Class / Grade C)","DAE Aerospace","DAE Avionics","Equivalent or Above","Bachelor","Master","Others — specify"],
    exp: 5,
    expAlt: 2,
    expText: "5 years aviation maintenance / engineering, OR 2 years aircraft investigation",
    licCat: "B1",
  },
  'tech-sup-tech': {
    label: "Technical Supervisor (Tech Investigator) (BPS-13)",
    seats: 1,
    group: "tech",
    bps: 13,
    skill: "Aviation knowledge test",
    eduText: "Pre-Engineering (2nd Class / Grade C), or DAE Aerospace",
    eduOptions: ["Pre-Engineering (2nd Class / Grade C)","DAE Aerospace","DAE Avionics","Equivalent or Above","Bachelor","Master","Others — specify"],
    exp: 5,
    expAlt: 2,
    expText: "5 years aviation maintenance / engineering, OR 2 years aircraft investigation",
    licCat: "B1",
  },
  'tech-sup-ats': {
    label: "Technical Supervisor (ATS Investigator) (BPS-13)",
    seats: 1,
    group: "tech",
    bps: 13,
    skill: "Aviation knowledge test",
    eduText: "Pre-Engineering (2nd Class / Grade C), or DAE Aerospace",
    eduOptions: ["Pre-Engineering (2nd Class / Grade C)","DAE Aerospace","DAE Avionics","Equivalent or Above","Bachelor","Master","Others — specify"],
    exp: 5,
    expAlt: 2,
    expText: "5 years aviation maintenance / engineering, OR 2 years aircraft investigation",
    licCat: "ATC",
  },
  'tech-sup-fdr': {
    label: "Technical Supervisor (Flight Data Recorder Tech) (BPS-13)",
    seats: 1,
    group: "tech",
    bps: 13,
    skill: "Aviation knowledge test",
    eduText: "Pre-Engineering (2nd Class / Grade C), or DAE Aerospace",
    eduOptions: ["Pre-Engineering (2nd Class / Grade C)","DAE Aerospace","DAE Avionics","Equivalent or Above","Bachelor","Master","Others — specify"],
    exp: 5,
    expAlt: 2,
    expText: "5 years aviation maintenance / engineering, OR 2 years aircraft investigation",
    licCat: "B2",
  },
  'tech-asst-cvr': {
    label: "Technical Assistant (Cockpit Voice Recorder) (BPS-11)",
    seats: 1,
    group: "tech",
    bps: 11,
    skill: "Aviation knowledge test",
    eduText: "Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics",
    eduOptions: ["Pre-Engineering (2nd Class / Grade C)","DAE Aerospace","DAE Avionics","Equivalent or Above","Bachelor","Master","Others — specify"],
    exp: 3,
    expAlt: 1,
    expText: "3 years aviation maintenance / engineering, OR 1 year aircraft investigation",
    licCat: "B2",
  },
  'tech-asst-wreck': {
    label: "Technical Assistant (Wreckage Hanger) (BPS-11)",
    seats: 1,
    group: "tech",
    bps: 11,
    skill: "Aviation knowledge test",
    eduText: "Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics",
    eduOptions: ["Pre-Engineering (2nd Class / Grade C)","DAE Aerospace","DAE Avionics","Equivalent or Above","Bachelor","Master","Others — specify"],
    exp: 3,
    expAlt: 1,
    expText: "3 years aviation maintenance / engineering, OR 1 year aircraft investigation",
    licCat: "B1",
  },
  'tech-asst-oproom': {
    label: "Technical Assistant (Operation Room) (BPS-11)",
    seats: 3,
    group: "tech",
    bps: 11,
    skill: "Aviation knowledge test",
    eduText: "Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics",
    eduOptions: ["Pre-Engineering (2nd Class / Grade C)","DAE Aerospace","DAE Avionics","Equivalent or Above","Bachelor","Master","Others — specify"],
    exp: 3,
    expAlt: 1,
    expText: "3 years aviation maintenance / engineering, OR 1 year aircraft investigation",
    licCat: "B1/B2",
  },
  'tech-asst-ops': {
    label: "Technical Assistant (Ops Investigator) (BPS-11)",
    seats: 3,
    group: "tech",
    bps: 11,
    skill: "Aviation knowledge test",
    eduText: "Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics",
    eduOptions: ["Pre-Engineering (2nd Class / Grade C)","DAE Aerospace","DAE Avionics","Equivalent or Above","Bachelor","Master","Others — specify"],
    exp: 3,
    expAlt: 1,
    expText: "3 years aviation maintenance / engineering, OR 1 year aircraft investigation",
    licCat: "B1/B2",
  },
  'tech-asst-tech': {
    label: "Technical Assistant (Tech Investigator) (BPS-11)",
    seats: 3,
    group: "tech",
    bps: 11,
    skill: "Aviation knowledge test",
    eduText: "Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics",
    eduOptions: ["Pre-Engineering (2nd Class / Grade C)","DAE Aerospace","DAE Avionics","Equivalent or Above","Bachelor","Master","Others — specify"],
    exp: 3,
    expAlt: 1,
    expText: "3 years aviation maintenance / engineering, OR 1 year aircraft investigation",
    licCat: "B1",
  },
  'tech-asst-ats': {
    label: "Technical Assistant (ATS Investigator) (BPS-11)",
    seats: 3,
    group: "tech",
    bps: 11,
    skill: "Aviation knowledge test",
    eduText: "Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics",
    eduOptions: ["Pre-Engineering (2nd Class / Grade C)","DAE Aerospace","DAE Avionics","Equivalent or Above","Bachelor","Master","Others — specify"],
    exp: 3,
    expAlt: 1,
    expText: "3 years aviation maintenance / engineering, OR 1 year aircraft investigation",
    licCat: "ATC",
  },
  'medical-asst': {
    label: "Medical Assistant (Medical Investigator) (BPS-11)",
    seats: 1,
    group: "medical",
    bps: 11,
    skill: "Aviation knowledge test",
    eduText: "Pre-Medical (Intermediate), or Diploma in Medicines",
    eduOptions: ["Pre-Medical (Intermediate)","Diploma in Medicines"],
    exp: 3,
    expAlt: 1,
    expText: "3 years relevant experience, OR 1 year aircraft investigation",
  },
  'hf-asst': {
    label: "Human Factor Assistant (HF Investigator) (BPS-11)",
    seats: 1,
    group: "hf",
    bps: 11,
    skill: "Aviation knowledge test",
    eduText: "Intermediate, or Diploma in Psychology",
    eduOptions: ["Intermediate","Diploma in Psychology"],
    exp: 3,
    expAlt: 1,
    expText: "3 years Human Factor experience, OR 1 year aircraft investigation",
  },
  'assistant': {
    label: "Assistant (BPS-15)",
    seats: 2,
    group: "nontech",
    bps: 15,
    skill: "Typing test",
    eduText: "2nd Class Bachelor's degree",
    eduOptions: ["Intermediate (2nd Class)","Intermediate (1st Class)","Bachelor","Master","Equivalent","Others — specify"],
    exp: 0,
    expAlt: 0,
    expText: "No experience required",
    typing: 30,
  },
  'steno': {
    label: "Steno (BPS-14)",
    seats: 2,
    group: "nontech",
    bps: 14,
    skill: "Typing test",
    eduText: "Intermediate",
    eduOptions: ["Intermediate (2nd Class)","Intermediate (1st Class)","Bachelor","Master","Equivalent","Others — specify"],
    exp: 0,
    expAlt: 0,
    expText: "No experience required",
    typing: 30,
    shorthand: 80,
  },
  'udc': {
    label: "UDC (BPS-13)",
    seats: 3,
    group: "nontech",
    bps: 13,
    skill: "Typing test",
    eduText: "Intermediate",
    eduOptions: ["Intermediate (2nd Class)","Intermediate (1st Class)","Bachelor","Master","Equivalent","Others — specify"],
    exp: 0,
    expAlt: 0,
    expText: "No experience required",
    typing: 25,
    typingMax: 30,
  },
  'it-asst': {
    label: "IT Assistant (BPS-12)",
    seats: 1,
    group: "it",
    bps: 12,
    skill: "Aviation knowledge test",
    eduText: "Intermediate in Computer Science",
    eduOptions: ["Intermediate in Computer Science (2nd Class)","Intermediate in Computer Science (1st Class)","Bachelor","Master","Equivalent","Others — specify"],
    exp: 0,
    expAlt: 0,
    expText: "No experience required",
  },
  'driver': {
    label: "Staff Car Driver (BPS-4)",
    seats: 5,
    group: "driver",
    bps: 4,
    skill: "Driving test",
    eduText: "Primary pass (Matric preferred)",
    eduOptions: ["Primary","Matric (preferred)","Bachelor","Master","Equivalent","Others — specify"],
    exp: 0,
    expAlt: 0,
    expText: "No experience required",
    licence: true,
  },
} as const satisfies Record<string, Post>;

export type PostKey = keyof typeof posts;
export const postKeys = Object.keys(posts) as PostKey[];

export function postFor(key: PostKey): Post {
  return posts[key];
}

export function technicalPost(key: PostKey) {
  const { group } = postFor(key);
  return group === 'tech' || group === 'medical' || group === 'hf';
}
