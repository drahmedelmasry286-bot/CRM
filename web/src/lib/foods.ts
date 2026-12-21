// Common foods for building diet plans: one usual portion each, with approximate calories and macros.
// The doctor can still type any food that isn't here.
export interface Food { name: string; cat: string; qty: string; kcal: number; p: number; c: number; f: number }
const F = (cat: string, name: string, qty: string, kcal: number, p: number, c: number, f: number): Food => ({ name, cat, qty, kcal, p, c, f });

export const FOODS: Food[] = [
  // Protein
  F('Protein', 'Boiled egg', '1 egg', 70, 6, 0.5, 5), F('Protein', 'Egg whites', '3 whites', 50, 11, 1, 0), F('Protein', 'Omelette, 2 eggs with vegetables', '1 omelette', 180, 13, 4, 12),
  F('Protein', 'Grilled chicken breast', '100 g', 165, 31, 0, 4), F('Protein', 'Minced chicken, blended with broth', '3 tbsp', 90, 14, 1, 3), F('Protein', 'Grilled fish (tilapia / bolti)', '100 g', 130, 26, 0, 3),
  F('Protein', 'Grilled salmon', '100 g', 210, 22, 0, 13), F('Protein', 'Tuna in water', '1/2 can', 90, 20, 0, 1), F('Protein', 'Lean beef / kofta, grilled', '100 g', 220, 26, 2, 12),
  F('Protein', 'Shrimp, grilled', '100 g', 100, 24, 0, 1), F('Protein', 'Turkey slices', '50 g', 55, 10, 1, 1), F('Protein', 'Protein shake (whey + water)', '1 scoop', 120, 24, 3, 1.5),
  F('Protein', 'Protein shake with skimmed milk', '250 ml', 200, 32, 14, 2),
  // Dairy
  F('Dairy', 'Light yoghurt, plain', '1 cup (170 g)', 90, 9, 12, 0.5), F('Dairy', 'Greek yoghurt, light', '1 cup (170 g)', 100, 17, 6, 0.7), F('Dairy', 'Skimmed milk', '200 ml', 70, 7, 10, 0.2),
  F('Dairy', 'Lactose-free milk', '200 ml', 90, 7, 10, 2.5), F('Dairy', 'White cheese, light (areesh)', '50 g', 50, 8, 2, 1), F('Dairy', 'Cottage cheese', '100 g', 90, 12, 3, 2.5),
  F('Dairy', 'Light labneh', '1 tbsp', 35, 2, 1, 2.5), F('Dairy', 'Rayeb / laban', '150 ml', 70, 5, 7, 2), F('Dairy', 'Roumi / cheddar cheese', '30 g', 115, 7, 0.5, 9),
  // Legumes
  F('Legumes', 'Foul medames, little oil', '4 tbsp', 110, 7, 15, 3), F('Legumes', 'Mashed foul, no oil', '3 tbsp', 75, 5, 11, 0.5), F('Legumes', 'Lentil soup, blended', '1 cup', 150, 9, 22, 3),
  F('Legumes', 'Lentil soup, strained', '150 ml', 80, 5, 12, 1), F('Legumes', 'Chickpeas / hummus', '2 tbsp', 70, 2, 6, 5), F('Legumes', 'Falafel (ta\'meya), baked', '2 pieces', 110, 4, 12, 5),
  // Carbs
  F('Carbs', 'Baladi bread', '1/4 loaf', 70, 2.5, 14, 0.4), F('Carbs', 'Brown / bran bread', '1/2 loaf', 100, 4, 19, 1), F('Carbs', 'Toast, whole wheat', '1 slice', 70, 3, 12, 1),
  F('Carbs', 'Rice, white, cooked', '4 tbsp', 100, 2, 22, 0.2), F('Carbs', 'Brown rice, cooked', '4 tbsp', 90, 2, 19, 0.7), F('Carbs', 'Pasta, cooked', '1/2 cup', 110, 4, 22, 0.6),
  F('Carbs', 'Freekeh, cooked', '4 tbsp', 90, 3, 18, 0.5), F('Carbs', 'Oats', '4 tbsp (30 g)', 115, 4, 20, 2), F('Carbs', 'Potato, boiled', '1 medium', 130, 3, 30, 0.2),
  F('Carbs', 'Sweet potato, baked', '1 small', 100, 2, 23, 0.1), F('Carbs', 'Quinoa, cooked', '4 tbsp', 90, 3, 16, 1.5),
  // Vegetables
  F('Vegetables', 'Green salad, no oil', '1 plate', 35, 2, 7, 0.3), F('Vegetables', 'Salad with olive oil', '1 plate', 90, 2, 7, 6), F('Vegetables', 'Cooked vegetables (zucchini, carrot, beans)', '1 cup', 60, 3, 12, 0.5),
  F('Vegetables', 'Mashed zucchini or carrot', '2 tbsp', 15, 0.5, 3, 0.1), F('Vegetables', 'Cucumber', '1 medium', 15, 1, 3, 0.1), F('Vegetables', 'Tomato', '1 medium', 20, 1, 4, 0.2),
  F('Vegetables', 'Sautéed spinach / molokhia, little oil', '1 cup', 70, 4, 7, 3.5), F('Vegetables', 'Vegetable soup', '1 cup', 70, 3, 12, 1.5),
  // Fruit
  F('Fruit', 'Apple', '1 medium', 95, 0.5, 25, 0.3), F('Fruit', 'Orange', '1 medium', 60, 1, 15, 0.2), F('Fruit', 'Guava', '1 medium', 40, 1.5, 8, 0.5),
  F('Fruit', 'Banana', '1 small', 90, 1, 23, 0.3), F('Fruit', 'Papaya', '1 cup', 60, 0.7, 15, 0.4), F('Fruit', 'Strawberries', '1 cup', 50, 1, 12, 0.5),
  F('Fruit', 'Dates', '2 dates', 130, 1, 35, 0), F('Fruit', 'Watermelon', '1 cup', 45, 1, 11, 0.2),
  // Fats & nuts
  F('Fats & nuts', 'Olive oil', '1 tsp', 40, 0, 0, 4.5), F('Fats & nuts', 'Almonds / nuts', '10 pieces', 70, 2.5, 2.5, 6), F('Fats & nuts', 'Peanut butter', '1 tbsp', 95, 4, 3, 8),
  F('Fats & nuts', 'Avocado', '1/2', 120, 1.5, 6, 11), F('Fats & nuts', 'Tahini', '1 tbsp', 90, 3, 3, 8),
  // Liquids (post-op)
  F('Liquids', 'Water', '30 ml sips', 0, 0, 0, 0), F('Liquids', 'Clear broth, fat removed', '200 ml', 15, 2, 1, 0.5), F('Liquids', 'Sugar-free jelly', '1/2 cup', 10, 1, 0, 0),
  F('Liquids', 'Diluted apple juice, no sugar', '60 ml', 15, 0, 4, 0), F('Liquids', 'Chamomile / anise tea, no sugar', '1 cup', 2, 0, 0.5, 0), F('Liquids', 'Green tea, no sugar', '1 cup', 2, 0, 0, 0),
  F('Liquids', 'Coffee, no sugar', '1 cup', 5, 0, 0, 0),
];
export const FOOD_CATS = [...new Set(FOODS.map(f => f.cat))];
export const findFood = (name: string) => FOODS.find(f => f.name.toLowerCase() === name.trim().toLowerCase());

export const MEAL_SLOTS: [string, string][] = [['Breakfast', '08:00'], ['Snack', '10:30'], ['Lunch', '14:00'], ['Snack', '17:00'], ['Dinner', '20:00'], ['Before bed', '22:00'], ['All day', ''], ['Pre-workout', '17:00'], ['Post-workout', '19:00']];
export const STRUCTURES: { name: string; desc: string; slots: [string, string][] }[] = [
  { name: '3 meals', desc: 'Breakfast, lunch, dinner', slots: [['Breakfast', '08:00'], ['Lunch', '14:00'], ['Dinner', '20:00']] },
  { name: '3 meals + 2 snacks', desc: 'The usual weight-loss day', slots: [['Breakfast', '08:00'], ['Snack', '11:00'], ['Lunch', '14:00'], ['Snack', '17:00'], ['Dinner', '20:00']] },
  { name: '6 small meals', desc: 'After surgery, every 2–3 hours', slots: [['Breakfast', '08:00'], ['Snack', '10:30'], ['Lunch', '13:00'], ['Snack', '16:00'], ['Dinner', '19:00'], ['Before bed', '21:30']] },
  { name: 'Liquids all day', desc: 'Stage 1: sips every 15 minutes', slots: [['All day', 'Every 15 min']] },
];
export const PRESET_RULES = ['Eat protein first', 'Chew every bite 20–30 times', 'No drinks 30 minutes before and after meals', 'Sip slowly, never gulp', 'Stop at the first sign of fullness', 'Eat every 3–4 hours', 'Half the plate vegetables', 'Walk 30 minutes a day', '2–2.5 L water a day', 'Weigh once a week, same day and time', 'Take 20–30 minutes for each meal', 'Same meal times every day'];
export const PRESET_AVOID = ['Sugar, honey and sweets', 'Fizzy drinks', 'Fruit juices', 'Fried food', 'Fast food', 'White bread, rice and pasta', 'Straws', 'Caffeine', 'Alcohol', 'Full-fat dairy', 'Tough meat and steak', 'Nuts and seeds', 'Late-night snacks', 'Eating and drinking at the same time'];
export const PRESET_SUPP = ['Chewable multivitamin', 'Multivitamin', 'Calcium citrate 500 mg × 2', 'Vitamin D 1000–3000 IU', 'Vitamin B12', 'Iron (if prescribed)', 'Protein supplement', 'Omega-3', 'Magnesium', 'Electrolytes', 'Probiotic'];
