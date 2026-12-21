const { ready } = require('./_lib');

module.exports = async (req, res) => {
  try {
    const data = await ready();
    res.status(200).json({ publicKey: data.vapid.publicKey });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Speicher nicht erreichbar' });
  }
};
