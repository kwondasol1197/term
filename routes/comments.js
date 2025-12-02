
const express = require('express');
const router = express.Router();

router.get('/:recipeId', async (req, res) => {
  try {
    res.json({ message: '댓글 기능은 아직 개발 중입니다!' });
  } catch (err) {
    res.status(500).json({ message: '서버 오류가 발생했어요.' });
  }
});

module.exports = router;