// Layer helpers (most layer state lives in editor.js).
// This module provides utility functions for layer operations.

function createLayerData(width, height, fill = -1) {
  return new Array(width * height).fill(fill);
}

function cloneLayer(layer) {
  return {
    ...layer,
    data: layer.data.slice(),
  };
}

function isTileLayer(layer) {
  return layer && layer.type === 'tile';
}

function getLayerDisplayName(layer) {
  if (!layer) return '(ninguna)';
  return layer.name + (layer.overPlayer ? ' (over player)' : '');
}

Object.assign(window, { createLayerData, cloneLayer, isTileLayer, getLayerDisplayName });