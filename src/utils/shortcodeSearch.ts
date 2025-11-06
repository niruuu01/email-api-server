/**
 * Utility functions for shortcode search functionality
 * Allows users to search menu items using first letters of each word
 * Example: "Chicken Biryani" can be found by typing "cb"
 */

/**
 * Generates shortcode for a given text by taking first letter of each word
 * @param text - The text to generate shortcode from
 * @returns The shortcode (first letters of each word)
 */
export const generateShortcode = (text: string): string => {
  return text
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0))
    .join('');
};

/**
 * Checks if a search query matches an item name using shortcode logic
 * @param itemName - The name of the menu item
 * @param searchQuery - The user's search query
 * @returns true if the search query matches the item name or its shortcode
 */
export const matchesShortcode = (itemName: string, searchQuery: string): boolean => {
  const query = searchQuery.toLowerCase().trim();
  const name = itemName.toLowerCase();
  
  // If query is empty, return true (show all items)
  if (!query) return true;
  
  // First check if it's a regular substring match
  if (name.includes(query)) {
    return true;
  }
  
  // Then check shortcode match
  const shortcode = generateShortcode(itemName);
  return shortcode.includes(query);
};

/**
 * Enhanced search function that combines regular search with shortcode search
 * @param items - Array of menu items to search through
 * @param searchQuery - The user's search query
 * @param nameProperty - The property name that contains the item name (default: 'name')
 * @returns Filtered array of items that match the search query
 */
export const searchMenuItems = <T extends Record<string, any>>(
  items: T[],
  searchQuery: string,
  nameProperty: string = 'name'
): T[] => {
  if (!searchQuery.trim()) {
    return items;
  }
  
  return items.filter(item => {
    const itemName = item[nameProperty];
    if (typeof itemName !== 'string') {
      return false;
    }
    
    return matchesShortcode(itemName, searchQuery);
  });
};

/**
 * Get shortcode examples for common menu items (for documentation/help)
 */
export const getShortcodeExamples = () => {
  return [
    { name: 'Chicken Biryani', shortcode: 'cb' },
    { name: 'Chicken Tikka Kabab', shortcode: 'ctk' },
    { name: 'Mutton Curry', shortcode: 'mc' },
    { name: 'Paneer Butter Masala', shortcode: 'pbm' },
    { name: 'Dal Makhani', shortcode: 'dm' },
    { name: 'Butter Naan', shortcode: 'bn' },
    { name: 'Jeera Rice', shortcode: 'jr' },
    { name: 'Gulab Jamun', shortcode: 'gj' }
  ];
};
