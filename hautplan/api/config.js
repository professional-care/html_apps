module.exports = (req, res) => {
  if (!process.env.VAPID_PUBLIC_KEY) return res.status(500).json({ error: 'VAPID_PUBLIC_KEY fehlt' });
  res.status(200).json({ publicKey: process.env.VAPID_PUBLIC_KEY });
};
