const express = require('express');
const router = express.Router();
const Recipe = require('../models/Recipe');
const auth = require('../middleware/auth');
const Comment = require('../models/Comment');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// 업로드 폴더 없으면 생성
const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

// multer 설정
const storage = multer.diskStorage({
  destination: function(req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function(req, file, cb) {
    const ext = path.extname(file.originalname) || '.jpg';
    const filename = `${Date.now()}-${Math.random().toString(16).slice(2)}${ext}`;
    cb(null, filename);
  }
});
const upload = multer({ storage });

// 전체 목록 (토큰 없이도 보이게 하려면 auth 제거)
router.get('/', async (req, res) => {
  try {
    const recipes = await Recipe.find()
      .sort({ createdAt: -1 })
      .populate('creator', 'username profileImage');
    res.json(recipes);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 내 레시피 (먼저 선언: /:id 보다 위)
router.get('/mine', auth, async (req, res) => {
  try {
    const recipes = await Recipe.find({ creator: req.user.id })
      .sort({ createdAt: -1 })
      .populate('creator', 'username profileImage');
    res.json(recipes);
  } catch (err) {
    console.error('내 레시피 조회 오류:', err.message);
    res.status(500).json({ message: '서버 오류가 발생했습니다.' });
  }
});

// 레시피 생성 (multipart/form-data)
router.post('/', auth, upload.single('image'), async (req, res) => {
  try {
    console.log('[POST /api/recipes] req.file:', req.file);
    console.log('[POST /api/recipes] raw body keys:', Object.keys(req.body));

    const safeJSON = (v, fallback=[]) => {
      if (!v) return fallback;
      if (Array.isArray(v)) return v;
      try { return JSON.parse(v); } catch { return fallback; }
    };

    const title = req.body.title;
    const cookingTime = Number(req.body.cookingTime);
    const difficulty = req.body.difficulty;
    const category = req.body.category;
    const ingredients = safeJSON(req.body.ingredients);
    const steps = safeJSON(req.body.steps);
    const tags = safeJSON(req.body.tags).map(t => t.toString().trim()).filter(Boolean);

    if (!title) return res.status(400).json({ message: '제목이 필요합니다.' });

    const imageUrl = req.file ? `/uploads/${req.file.filename}` : undefined;
    console.log('[POST /api/recipes] imageUrl set to:', imageUrl);

    const recipe = new Recipe({
      title,
      cookingTime,
      difficulty,
      category,
      ingredients,
      steps,
      tags,
      imageUrl,
      creator: req.user.id
    });

    await recipe.save();
    const populated = await Recipe.findById(recipe._id).populate('creator', 'username profileImage');
    res.status(201).json(populated);
  } catch (err) {
    console.error('레시피 생성 오류 상세:', err);
    res.status(500).json({ message: '서버 오류가 발생했습니다.' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const recipe = await Recipe.findById(req.params.id)
      .populate('creator', 'username profileImage')
      .lean(); // comments populate 제거

    if (!recipe) return res.status(404).json({ message: '레시피를 찾을 수 없습니다.' });

    // 댓글을 함께 보내고 싶다면 (선택)
    // const comments = await Comment.find({ recipe: req.params.id })
    //   .populate('user', 'username profileImage')
    //   .sort({ createdAt: -1 })
    //   .lean();
    // return res.json({ ...recipe, comments });

    return res.json(recipe);
  } catch (err) {
    console.error('레시피 상세 조회 오류:', err.message);
    res.status(500).json({ message: '서버 오류가 발생했습니다.' });
  }
});

router.put('/:id', auth, upload.single('image'), async (req, res) => {
  try {
    const recipe = await Recipe.findById(req.params.id);
    if (!recipe) return res.status(404).json({ message: '레시피를 찾을 수 없습니다.' });
    if (recipe.creator.toString() !== req.user.id) {
      return res.status(403).json({ message: '권한이 없습니다.' });
    }

    if (req.file) {
      recipe.imageUrl = `/uploads/${req.file.filename}`;
    }

    Object.assign(recipe, req.body);
    if (req.body.tags && typeof req.body.tags === 'string') {
      recipe.tags = req.body.tags.split(',').map(t => t.trim()).filter(Boolean);
    }

    const updated = await recipe.save();
    res.json(updated);
  } catch (err) {
    console.error('레시피 수정 오류:', err.message);
    res.status(400).json({ message: err.message });
  }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    const recipe = await Recipe.findById(req.params.id);
    if (!recipe) return res.status(404).json({ message: '레시피를 찾을 수 없습니다.' });
    if (recipe.creator.toString() !== req.user.id) {
      return res.status(403).json({ message: '권한이 없습니다.' });
    }
    await Recipe.findByIdAndDelete(req.params.id);
    res.json({ message: '레시피가 삭제되었습니다.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/:id/like', auth, async (req, res) => {
  try {
    const recipe = await Recipe.findById(req.params.id);
    if (!recipe) return res.status(404).json({ message: '레시피를 찾을 수 없습니다.' });

    const idx = recipe.likes.findIndex(l => l.toString() === req.user.id);
    if (idx === -1) {
      recipe.likes.push(req.user.id);
      await recipe.save();
      return res.json({ message: '좋아요가 추가되었습니다.', recipe });
    } else {
      recipe.likes.splice(idx, 1);
      await recipe.save();
      return res.json({ message: '좋아요가 취소되었습니다.', recipe });
    }
  } catch (err) {
    console.error('좋아요 처리 오류:', err);
    res.status(500).json({ message: '서버 오류가 발생했습니다.' });
  }
});

router.post('/:recipeId/comments', auth, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || text.trim() === '') {
      return res.status(400).json({ message: '댓글 내용을 입력해주세요.' });
    }
    const recipe = await Recipe.findById(req.params.recipeId);
    if (!recipe) return res.status(404).json({ message: '레시피를 찾을 수 없습니다.' });

    const newComment = new Comment({
      text,
      user: req.user.id,
      recipe: req.params.recipeId,
    });
    const saved = await newComment.save();
    const populated = await Comment.findById(saved._id).populate('user', 'username profileImage');
    res.status(201).json(populated);
  } catch (err) {
    console.error('댓글 추가 오류:', err);
    res.status(500).json({ message: '서버 오류가 발생했습니다.' });
  }
});

router.get('/:recipeId/comments', async (req, res) => {
  try {
    const recipe = await Recipe.findById(req.params.recipeId);
    if (!recipe) return res.status(404).json({ message: '레시피를 찾을 수 없습니다.' });

    const comments = await Comment.find({ recipe: req.params.recipeId })
      .populate('user', 'username profileImage')
      .sort({ createdAt: -1 });
    res.json(comments);
  } catch (err) {
    console.error('댓글 불러오기 오류:', err);
    res.status(500).json({ message: '서버 오류가 발생했습니다.' });
  }
});

module.exports = router;
