/**
 * Bangladesh Reference Data
 * Divisions, districts, upazilas, and postcodes for use with AbedonFill profiles.
 * Data adapted from reference implementation for Bengali/English form support.
 * All data is local-only; no external dependencies or network calls.
 */

export type DivisionName = 
  | 'Dhaka' 
  | 'Chittagong' 
  | 'Khulna' 
  | 'Barisal' 
  | 'Sylhet' 
  | 'Rajshahi' 
  | 'Rangpur' 
  | 'Mymensingh';

export interface DistrictInfo {
  name: string;
  bnName: string;
  postcodeRange: string;
  divisions: DivisionName[];
}

export interface UpazilaInfo {
  name: string;
  bnName: string;
  district: string;
  postcode: string;
}

export const DIVISIONS: DivisionName[] = [
  'Dhaka', 
  'Chittagong', 
  'Khulna', 
  'Barisal', 
  'Sylhet', 
  'Rajshahi', 
  'Rangpur', 
  'Mymensingh'
];

export const DISTRICTS: Record<DivisionName, DistrictInfo> = {
  Dhaka: {
    name: 'Dhaka',
    bnName: 'ঢাকা',
    postcodeRange: '1000-1359',
    divisions: ['Dhaka'],
  },
  Chittagong: {
    name: 'Chittagong',
    bnName: 'চট্টগ্রাম',
    postcodeRange: '4000-4359',
    divisions: ['Chittagong'],
  },
  Khulna: {
    name: 'Khulna',
    bnName: 'খুলনা',
    postcodeRange: '9000-9459',
    divisions: ['Khulna'],
  },
  Barisal: {
    name: 'Barisal',
    bnName: 'বরিশাল',
    postcodeRange: '8000-8459',
    divisions: ['Barisal'],
  },
  Sylhet: {
    name: 'Sylhet',
    bnName: 'সিলেট',
    postcodeRange: '3000-3359',
    divisions: ['Sylhet'],
  },
  Rajshahi: {
    name: 'Rajshahi',
    bnName: 'রাজশাহী',
    postcodeRange: '6000-6459',
    divisions: ['Rajshahi'],
  },
  Rangpur: {
    name: 'Rangpur',
    bnName: 'রংপুর',
    postcodeRange: '5000-5459',
    divisions: ['Rangpur'],
  },
  Mymensingh: {
    name: 'Mymensingh',
    bnName: 'ময়মনसिंह',
    postcodeRange: '2200-2259',
    divisions: ['Mymensingh'],
  },
};

// Full district list by division (most common districts)
export const DISTRICT_LIST: Record<DivisionName, string[]> = {
  Dhaka: [
    'Dhaka', 'Narayanganj', 'Munshiganj', 'Gazipur', 'Tangail', 
    'Manikganj', 'Madaripur', 'Shariatpur', 'Rajbari', 'Gopalpur'
  ],
  Chittagong: [
    'Chittagong', 'Cox\'s Bazar', 'Brahmanbaria', 'Comilla', 'Noakhali', 
    'Feni', 'Lakshmipur', 'Chandpur', 'Brahmanbaria'
  ],
  Khulna: [
    'Khulna', 'Bagerhat', 'Satkhira', 'Chuadanga', 'Jessore', 
    'Magura', 'Narail', 'Khulna', 'Patuakhali'
  ],
  Barisal: [
    'Barisal', 'Barguna', 'Patuakhali', 'Pirojpur', 
    'Jhalokathi', 'Bhola', 'Barisal'
  ],
  Sylhet: [
    'Sylhet', 'Moulvibazar', 'Habiganj', 'Sunamganj'
  ],
  Rajshahi: [
    'Rajshahi', 'Natore', 'Bogura', 'Jaipurhat', 'Sirajganj', 
    'Pabna', 'Naogaon'
  ],
  Rangpur: [
    'Rangpur', 'Lalmonirhat', 'Nilphamari', 'Kurigram', 
    'Dinajpur', 'Panchagarh', 'Thakurgaon'
  ],
  Mymensingh: [
    'Mymensingh', 'Jamalpur', 'Sherpur', 'Mymensingh'
  ],
};

// Upazila lists for major districts (subset for MVP)
export const UPZILA_LIST: Record<string, string[]> = {
  'Dhaka': ['Dhaka Sadar', 'Dasherkandi', 'Keraniganj', 'Nawabganj', 'Savar', 'Ashulia'],
  'Chittagong': ['Chandgaon', 'Double Mooring', 'Hasnabad', 'Mirsharai'],
  'Khulna': ['Khulna Sadar', 'Doulot', 'Rupsa'],
  'Barisal': ['Barisal Sadar', 'Wazirpur', 'Kalapara'],
  'Sylhet': ['Sylhet Sadar', 'Balaganj', 'Dakshin Surma'],
  'Rajshahi': ['Rajshahi Sadar', 'Godagari', 'Paba'],
  'Rangpur': ['Rangpur Sadar', 'Gurudaspur', 'Kaunia'],
  'Mymensingh': ['Mymensingh Sadar', 'Phulpur', 'Trishal'],
};

// Postcode ranges by district (major districts only)
export const DISTRICT_POSTCODES: Record<string, string> = {
  'Dhaka': '1000',
  'Chittagong': '4000',
  'Khulna': '9000',
  'Barisal': '8000',
  'Sylhet': '3000',
  'Rajshahi': '6000',
  'Rangpur': '5000',
  'Mymensingh': '2200',
};

// Education boards
export type EducationBoard = 
  | 'Dhaka' 
  | 'Chittagong' 
  | 'Khulna' 
  | 'Barisal' 
  | 'Sylhet' 
  | 'Rajshahi' 
  | 'Rangpur' 
  | 'Mymensingh'
  | 'Technical'
  | 'Madrasa';

export const EDUCATION_BOARDS: Record<EducationBoard, string> = {
  Dhaka: 'Dhaka Education Board',
  Chittagong: 'Chittagong Education Board',
  Khulna: 'Khulna Education Board',
  Barisal: 'Barisal Education Board',
  Sylhet: 'Sylhet Education Board',
  Rajshahi: 'Rajshahi Education Board',
  Rangpur: 'Rangpur Education Board',
  Mymensingh: 'Mymensingh Education Board',
  Technical: 'Bangladesh Technical Education Board',
  Madrasa: 'Bangladesh Madrasa Education Board',
};

// Degree types
export type DegreeType = 'SSC' | 'HSC' | 'Diploma' | 'Graduate' | 'Postgraduate' | 'Masters';

export const DEGREE_TYPE_NAMES: Record<DegreeType, string> = {
  SSC: 'Secondary School Certificate',
  HSC: 'Higher Secondary Certificate',
  Diploma: 'Diploma',
  Graduate: 'Graduate',
  Postgraduate: 'Postgraduate',
  Masters: 'Masters',
};

// Result types
export type ResultType = 'pass' | 'grade' | 'gpa' | 'number';

export const RESULT_TYPE_NAMES: Record<ResultType, string> = {
  pass: 'Pass',
  grade: 'Grade',
  gpa: 'GPA',
  number: 'Number',
};