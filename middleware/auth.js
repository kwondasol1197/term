
const jwt = require('jsonwebtoken');
const User = require('../models/User');
module.exports = async function(req, res, next) {

  const token = req.header('x-auth-token');
  

  if (!token) {
    return res.status(401).json({ message: '인증 토큰이 없어요. 로그인이 필요합니다.' });
  }

  try {

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'kwondasol');
    req.user = await User.findById(decoded.id).select('-password');
    next();
  } catch (err) {
    res.status(401).json({ message: '유효하지 않은 토큰이에요.' });
  }
};