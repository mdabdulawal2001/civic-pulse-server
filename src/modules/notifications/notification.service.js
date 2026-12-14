const { Notification } = require("./notification.model");

const createNotification = async (
  {
    recipientId,
    title,
    message,
    type = "system",
    relatedIssueId = null,
    relatedTaskId = null,
  },
  session = null
) => {
  if (!recipientId) return null;
  const opts = session ? { session } : {};
  const [doc] = await Notification.create(
    [
      {
        recipientId,
        title,
        message,
        type,
        relatedIssueId,
        relatedTaskId,
      },
    ],
    opts
  );
  return doc;
};

const createNotificationsBulk = async (items = [], session = null) => {
  const valid = items.filter((item) => item && item.recipientId);
  if (valid.length === 0) return [];
  const opts = session ? { session } : {};
  return Notification.insertMany(valid, opts);
};

module.exports = {
  createNotification,
  createNotificationsBulk,
};
