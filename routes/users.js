const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs'); 
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const auth = require('../middleware/auth');
const Recipe = require('../models/Recipe');

router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    let user = await User.findOne({ email });
    if (user) {
      return res.status(400).json({ message: '이미 등록된 이메일입니다.' });
    }

    user = await User.findOne({ username });
    if (user) {
      return res.status(400).json({ message: '이미 사용중인 유저네임입니다.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      username,
      email,
      password: hashedPassword
    });

    await newUser.save();

    res.status(201).json({ 
      message: '회원가입 성공!',
      user: {
        id: newUser._id,
        username: newUser.username,
        email: newUser.email
      }
    });
  } catch (err) {
    console.error('회원가입 오류:', err.message);
    res.status(500).json({ message: '서버 오류가 발생했어요.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: '이메일 또는 비밀번호가 일치하지 않아요.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: '이메일 또는 비밀번호가 일치하지 않아요.' });
    }

    const token = jwt.sign(
      { id: user._id },
      process.env.JWT_SECRET || 'kwondasol',
      { expiresIn: '24h' }
    );

    res.json({ 
      message: '로그인 성공!',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email
      }
    });
  } catch (err) {
    console.error('로그인 오류:', err.message);
    res.status(500).json({ message: '서버 오류가 발생했어요.' });
  }
});

router.get('/', async (req, res) => {
  try {
    const users = await User.find().select('-password');
    res.json(users);
  } catch (err) {
    console.error('사용자 조회 오류:', err.message);
    res.status(500).json({ message: '서버 오류가 발생했어요.' });
  }
});

router.get('/favorites', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const favoriteRecipes = await Recipe.find({ likes: userId })
                                       .populate('creator', 'username profileImage')
                                       .sort({ createdAt: -1 });

    res.json(favoriteRecipes);
  } catch (err) {
    console.error('즐겨찾기 레시피 불러오기 오류:', err);
    res.status(500).json({ message: '서버 오류가 발생했습니다.' });
  }
});

router.get('/:userId', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).select('-password');
    if (!user) {
      return res.status(404).json({ message: '사용자를 찾을 수 없어요.' });
    }
    res.json(user);
  } catch (err) {
    console.error('사용자 조회 오류:', err.message);
    res.status(500).json({ message: '서버 오류가 발생했어요.' });
  }
});

router.put('/profile', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { username, email, bio, profileImage } = req.body;

    const updateData = {};
    if (username) {
      const exists = await User.findOne({ username, _id: { $ne: userId } });
      if (exists) return res.status(400).json({ message: '이미 사용중인 유저네임입니다.' });
      updateData.username = username;
    }
    if (email) {
      const exists = await User.findOne({ email, _id: { $ne: userId } });
      if (exists) return res.status(400).json({ message: '이미 등록된 이메일입니다.' });
      updateData.email = email;
    }
    if (bio !== undefined) updateData.bio = bio;
    if (profileImage) updateData.profileImage = profileImage;

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: updateData },
      { new: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ message: '사용자를 찾을 수 없어요.' });
    }

    res.json({
      message: '프로필이 업데이트되었어요!',
      user
    });
  } catch (err) {
    console.error('프로필 업데이트 오류:', err.message);
    res.status(500).json({ message: '서버 오류가 발생했어요.' });
  }
});

router.put('/favorites/:recipeId', async (req, res) => {
  try {
    const { userId } = req.body;
    const { recipeId } = req.params;
    
    if (!userId) {
      return res.status(400).json({ message: '사용자 ID가 필요해요.' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: '사용자를 찾을 수 없어요.' });
    }

    const isAlreadyFavorite = user.favorites.includes(recipeId);

    if (isAlreadyFavorite) {
      user.favorites = user.favorites.filter(id => id.toString() !== recipeId);
    } else {
      user.favorites.push(recipeId);
    }

    await user.save();

    res.json({
      message: isAlreadyFavorite ? '좋아요를 취소했어요!' : '좋아요를 추가했어요!',
      favorites: user.favorites
    });
  } catch (err) {
    console.error('좋아요 처리 오류:', err.message);
    res.status(500).json({ message: '서버 오류가 발생했어요.' });
  }
});

router.put('/follow/:userId', async (req, res) => {
  try {
    const { followerId } = req.body; 
    const followingId = req.params.userId;
    
    if (followerId === followingId) {
      return res.status(400).json({ message: '자기 자신을 팔로우할 수 없어요.' });
    }

    const follower = await User.findById(followerId);
    if (!follower) {
      return res.status(404).json({ message: '사용자를 찾을 수 없어요.' });
    }

    const following = await User.findById(followingId);
    if (!following) {
      return res.status(404).json({ message: '팔로우할 사용자를 찾을 수 없어요.' });
    }

    const isAlreadyFollowing = follower.following.includes(followingId);

    if (isAlreadyFollowing) {
      follower.following = follower.following.filter(id => id.toString() !== followingId);
      following.followers = following.followers.filter(id => id.toString() !== followerId);
    } else {
      follower.following.push(followingId);
      following.followers.push(followerId);
    }

    await follower.save();
    await following.save();

    res.json({
      message: isAlreadyFollowing ? '언팔로우했어요!' : '팔로우했어요!',
      following: follower.following
    });
  } catch (err) {
    console.error('팔로우 처리 오류:', err.message);
    res.status(500).json({ message: '서버 오류가 발생했어요.' });
  }
});

router.get('/search/:keyword', async (req, res) => {
  try {
    const { keyword } = req.params;
    if (!keyword || keyword.length < 2) {
      return res.status(400).json({ message: '검색어는 2글자 이상이어야 해요.' });
    }

    const users = await User.find({
      username: { $regex: keyword, $options: 'i' } 
    }).select('username profileImage bio');

    res.json(users);
  } catch (err) {
    console.error('사용자 검색 오류:', err.message);
    res.status(500).json({ message: '서버 오류가 발생했어요.' });
  }
});

router.put('/change-password', async (req, res) => {
  try {
    const { userId, currentPassword, newPassword } = req.body;
    
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: '사용자를 찾을 수 없어요.' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: '현재 비밀번호가 일치하지 않아요.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    
    user.password = hashedPassword;
    await user.save();

    res.json({ message: '비밀번호가 성공적으로 변경되었어요!' });
  } catch (err) {
    console.error('비밀번호 변경 오류:', err.message);
    res.status(500).json({ message: '서버 오류가 발생했어요.' });
  }
});

module.exports = router;
