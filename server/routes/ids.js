/** For router.param: refuses ids that are not plain numbers before they reach the database. */
export function requireId(message) {
  return (req, res, next, id) => {
    if (!/^\d{1,15}$/.test(id)) return res.status(404).json({ error: message });
    next();
  };
}
