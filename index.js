const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// 업로드된 파일을 정적 제공
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

mongoose.connect('mongodb+srv://rnjsekthf15:1123aasz@cluster0.lc8uxra.mongodb.net/term?retryWrites=true&w=majority&appName=Cluster0')
.then(() => console.log('MongoDB 연결 성공'))
.catch(err => console.error('MongoDB 연결 실패:', err));

app.use('/api/recipes', require('./routes/recipes'));
app.use('/api/users', require('./routes/users'));
app.use('/api/comments', require('./routes/comments'));

app.listen(PORT, () => {
  console.log(`서버 실행 중: ${PORT}`);
});