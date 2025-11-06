/**
 * Test file for shortcode search functionality
 * Run this to verify the shortcode search works correctly
 */

import { generateShortcode, matchesShortcode, searchMenuItems } from './shortcodeSearch';

// Test data
const testMenuItems = [
  { id: 1, name: 'Chicken Biryani', price: 250 },
  { id: 2, name: 'Chicken Tikka Kabab', price: 180 },
  { id: 3, name: 'Mutton Curry', price: 300 },
  { id: 4, name: 'Paneer Butter Masala', price: 220 },
  { id: 5, name: 'Dal Makhani', price: 150 },
  { id: 6, name: 'Butter Naan', price: 60 },
  { id: 7, name: 'Jeera Rice', price: 120 },
  { id: 8, name: 'Gulab Jamun', price: 80 },
  { id: 9, name: 'Chicken Curry', price: 280 },
  { id: 10, name: 'Veg Biryani', price: 200 }
];

// Test generateShortcode function
console.log('=== Testing generateShortcode ===');
console.log('Chicken Biryani ->', generateShortcode('Chicken Biryani')); // Should be 'cb'
console.log('Chicken Tikka Kabab ->', generateShortcode('Chicken Tikka Kabab')); // Should be 'ctk'
console.log('Paneer Butter Masala ->', generateShortcode('Paneer Butter Masala')); // Should be 'pbm'

// Test matchesShortcode function
console.log('\n=== Testing matchesShortcode ===');
console.log('cb matches Chicken Biryani:', matchesShortcode('Chicken Biryani', 'cb')); // Should be true
console.log('ctk matches Chicken Tikka Kabab:', matchesShortcode('Chicken Tikka Kabab', 'ctk')); // Should be true
console.log('mc matches Mutton Curry:', matchesShortcode('Mutton Curry', 'mc')); // Should be true
console.log('xyz matches Chicken Biryani:', matchesShortcode('Chicken Biryani', 'xyz')); // Should be false

// Test partial matches
console.log('chicken matches Chicken Biryani:', matchesShortcode('Chicken Biryani', 'chicken')); // Should be true
console.log('biryani matches Chicken Biryani:', matchesShortcode('Chicken Biryani', 'biryani')); // Should be true

// Test searchMenuItems function
console.log('\n=== Testing searchMenuItems ===');
const cbResults = searchMenuItems(testMenuItems, 'cb');
console.log('Search "cb" results:', cbResults.map(item => item.name)); // Should include Chicken Biryani

const ctkResults = searchMenuItems(testMenuItems, 'ctk');
console.log('Search "ctk" results:', ctkResults.map(item => item.name)); // Should include Chicken Tikka Kabab

const chickenResults = searchMenuItems(testMenuItems, 'chicken');
console.log('Search "chicken" results:', chickenResults.map(item => item.name)); // Should include all chicken items

const biryaniResults = searchMenuItems(testMenuItems, 'biryani');
console.log('Search "biryani" results:', biryaniResults.map(item => item.name)); // Should include both biryanis

// Test edge cases
console.log('\n=== Testing Edge Cases ===');
const emptyResults = searchMenuItems(testMenuItems, '');
console.log('Empty search results count:', emptyResults.length); // Should return all items

const noMatchResults = searchMenuItems(testMenuItems, 'xyz');
console.log('No match search results:', noMatchResults.map(item => item.name)); // Should be empty

console.log('\n=== All Tests Complete ===');
