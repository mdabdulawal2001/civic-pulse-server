const mongoose = require("mongoose");

const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { collection: "counters" }
);

const Counter =
  mongoose.models.Counter || mongoose.model("Counter", counterSchema);

const getNextSequence = async (key, session = null) => {
  const doc = await Counter.findByIdAndUpdate(
    key,
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true, ...(session ? { session } : {}) }
  );
  return doc.seq;
};

const generateIssueNumber = async (session = null) => {
  const year = new Date().getFullYear();
  const seq = await getNextSequence(`issue-${year}`, session);
  return `CP-${year}-${String(seq).padStart(4, "0")}`;
};

const generateTaskNumber = async (session = null) => {
  const year = new Date().getFullYear();
  const seq = await getNextSequence(`task-${year}`, session);
  return `TSK-${year}-${String(seq).padStart(4, "0")}`;
};

module.exports = {
  generateIssueNumber,
  generateTaskNumber,
};
