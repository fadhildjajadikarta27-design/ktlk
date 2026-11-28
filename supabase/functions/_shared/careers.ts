export const careers = [
  {
    "id": "cleaning",
    "name": "Cleaning Service",
    "wage": 30000,
    "duration": 120,
    "skill": "Cleaning"
  },
  {
    "id": "security",
    "name": "Security",
    "wage": 40000,
    "duration": 180,
    "skill": "Security"
  },
  {
    "id": "farming",
    "name": "Petani",
    "wage": 45000,
    "duration": 180,
    "skill": "Farming"
  },
  {
    "id": "fishing",
    "name": "Nelayan",
    "wage": 50000,
    "duration": 180,
    "skill": "Fishing"
  },
  {
    "id": "cashier",
    "name": "Kasir",
    "wage": 55000,
    "duration": 180,
    "skill": "Cashier"
  },
  {
    "id": "courier",
    "name": "Kurir",
    "wage": 60000,
    "duration": 240,
    "skill": "Logistics"
  },
  {
    "id": "barista",
    "name": "Barista",
    "wage": 65000,
    "duration": 240,
    "skill": "Brewing"
  },
  {
    "id": "shopkeeper",
    "name": "Shopkeeper",
    "wage": 75000,
    "duration": 240,
    "skill": "Retail"
  },
  {
    "id": "driver",
    "name": "Ojek Online",
    "wage": 80000,
    "duration": 300,
    "skill": "Driving"
  },
  {
    "id": "chef",
    "name": "Chef",
    "wage": 90000,
    "duration": 300,
    "skill": "Cooking"
  }
] as const;
export type CareerId = typeof careers[number]['id'];
export type CareerProgress = { xp: number; shifts: number };
export function careerRank(xp: number) {
  const level = 1 + Math.floor(Math.max(0,xp)/100);
  const [title,multiplier] = level >= 50 ? ['Expert',2.5] as const : level >= 35 ? ['Manager',2.2] as const : level >= 20 ? ['Supervisor',1.8] as const : level >= 10 ? ['Senior',1.5] as const : level >= 5 ? ['Junior',1.2] as const : ['Trainee',1] as const;
  return {level,title,multiplier};
}
export function careerDefinition(id: unknown) { return careers.find(job => job.id === id); }
