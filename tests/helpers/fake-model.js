// Minimal in-memory stand-in for the Mongoose calls the services make.
const OPERATORS = {
  $gt: (value, limit) => value > limit,
  $gte: (value, limit) => value >= limit,
  $lt: (value, limit) => value < limit,
  $nin: (value, list) => !list.includes(value),
};

function matches(doc, filter) {
  return Object.entries(filter).every(([field, condition]) =>
    condition !== null && typeof condition === "object"
      ? Object.entries(condition).every(([operator, limit]) =>
          OPERATORS[operator](doc[field], limit)
        )
      : doc[field] === condition
  );
}

function query(docs, finish) {
  let result = docs;

  const chain = {
    sort(order) {
      result = [...result].sort((a, b) => {
        for (const [field, direction] of Object.entries(order)) {
          if (a[field] !== b[field]) {
            return (a[field] > b[field] ? 1 : -1) * direction;
          }
        }
        return 0;
      });
      return chain;
    },
    limit(count) {
      result = result.slice(0, count);
      return chain;
    },
    select: () => chain,
    lean: () => chain,
    then: (resolve, reject) =>
      Promise.resolve(finish(result)).then(resolve, reject),
  };

  return chain;
}

export function createFakeModel() {
  const model = {
    docs: [],
    find: (filter = {}) =>
      query(
        model.docs.filter((doc) => matches(doc, filter)),
        (docs) => docs
      ),
    findOne: (filter = {}) =>
      query(
        model.docs.filter((doc) => matches(doc, filter)),
        (docs) => docs[0] ?? null
      ),
    createIndexes: async () => {},
    countDocuments: async () => model.docs.length,
    create: async (data) => {
      const doc = { ...data, save: async () => doc };
      model.docs.push(doc);
      return doc;
    },
    insertMany: async (docs) => {
      model.docs.push(...docs);
      return docs;
    },
    deleteMany: async () => {
      const deletedCount = model.docs.length;
      model.docs = [];
      return { deletedCount };
    },
    findOneAndUpdate: async (_filter, { $set }) => {
      if (model.docs.length === 0) await model.create({});
      return Object.assign(model.docs[0], $set);
    },
    bulkWrite: async (operations) => {
      let upsertedCount = 0;
      for (const { updateOne, replaceOne, deleteMany } of operations) {
        if (deleteMany) {
          model.docs = model.docs.filter(
            (doc) => !matches(doc, deleteMany.filter)
          );
          continue;
        }
        if (replaceOne) {
          model.docs = model.docs.filter(
            (doc) => !matches(doc, replaceOne.filter)
          );
          model.docs.push(replaceOne.replacement);
          continue;
        }
        if (!model.docs.some((doc) => matches(doc, updateOne.filter))) {
          model.docs.push(updateOne.update.$setOnInsert);
          upsertedCount += 1;
        }
      }
      return { upsertedCount };
    },
  };

  return model;
}
