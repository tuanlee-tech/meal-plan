import rawData from '../../src/data.js';

function normalizeAssetPaths(value) {
  return JSON.parse(
    JSON.stringify(value).replace(/"\.\.\/assets\//g, '"./assets/')
  );
}

export const SYSTEM_TEMPLATE = normalizeAssetPaths(rawData.SYSTEM_TEMPLATE);
export const NUTRITION_GUIDE = normalizeAssetPaths(rawData.NUTRITION_GUIDE);
export const buildMenuShoppingItems = rawData.buildMenuShoppingItems;
export const MacroEngine = rawData.MacroEngine;
