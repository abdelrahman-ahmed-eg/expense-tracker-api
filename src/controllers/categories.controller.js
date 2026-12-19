'use strict';

const Category = require('../models/category.model');
const { ApiError } = require('../utils/ApiError');

/** Categories: the buckets transactions are filed under. */

function list(req, res) {
  let categories = Category.listForUser(req.user.id);
  if (req.query.type) {
    categories = categories.filter((category) => category.type === req.query.type);
  }
  res.json({ data: { categories } });
}

function create(req, res, next) {
  try {
    const { name, type, color } = req.body;

    const duplicate = Category.listForUser(req.user.id).find(
      (category) =>
        category.type === type && category.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw ApiError.conflict('You already have that category for this type', [
        { field: 'name', message: 'is already used by another category of this type' },
      ]);
    }

    const category = Category.create(req.user.id, { name, type, color });
    res.status(201).json({ data: { category } });
  } catch (error) {
    next(error);
  }
}

function update(req, res, next) {
  try {
    const id = Number(req.params.id);
    const current = Category.findById(req.user.id, id);
    if (!current) throw ApiError.notFound('Category not found');

    const category = Category.update(req.user.id, id, {
      name: req.body.name ?? current.name,
      type: req.body.type ?? current.type,
      color: req.body.color === undefined ? current.color : req.body.color,
    });

    res.json({ data: { category } });
  } catch (error) {
    next(error);
  }
}

function remove(req, res, next) {
  try {
    const id = Number(req.params.id);
    const category = Category.findById(req.user.id, id);
    if (!category) throw ApiError.notFound('Category not found');

    // transactions.category_id is ON DELETE SET NULL, so existing transactions
    // survive and simply become uncategorised.
    Category.remove(req.user.id, id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

module.exports = { list, create, update, remove };
