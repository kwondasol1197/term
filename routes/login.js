const express = require('express');
const router = express.Router();
const User = require('../models/User');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'kwondasol';

router.post('/register', async(req,res)=>{
    const { username,email, password } = req.body;
    const existingUser = await User.findOne({ $or: [{ username }, { email }] });
    if(existingUser){
        return res.status(400).json({message: '이미 존재하는 사용자입니다.'});
    }
    const newUser = new User({username, email,password});
    await newUser.save();
    res.status(201).json({message: '회원가입 성공'});
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  if (!user) {
    return res.status(400).json({ message: '사용자를 찾을 수 없습니다.' });
  }
  if (user.password !== password) {
    return res.status(400).json({ message: '비밀번호가 틀렸습니다.' });
  }

  const token = jwt.sign(
    { id: user._id },
    process.env.JWT_SECRET || 'kwondasol',
    { expiresIn: '24h' }
  );
  console.log('Generated Token:', token); 
  res.json({
    message: '로그인 성공!',
    token, 
    user: { id: user._id, username: user.username, email: user.email }
  });
});

module.exports = router;