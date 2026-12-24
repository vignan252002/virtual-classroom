// Express 4 does not catch errors from async handlers, so pass them on ourselves
export const wrap = (handler) => (req, res, next) => handler(req, res).catch(next);
