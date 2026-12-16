const express = require('express');
const app = express();
const PORT = 3000;

app.use(express.static('public'));


app.get('/calculate', (req, res) => {
    const rawL = req.query.L;
    const rawU = req.query.U;

    if (rawL === undefined || rawU === undefined || rawL === '' || rawU === '') {
        return res.status(400).json({ error: 'Необходимо передать оба параметра: L и U.' });
    }

    const L = Number(rawL);
    const U = Number(rawU);

    if (Number.isNaN(L) || Number.isNaN(U)) {
        return res.status(400).json({ error: 'Параметры L и U должны быть числами.' });
    }

    if (!Number.isInteger(L) || !Number.isInteger(U)) {
        return res.status(400).json({ error: 'Границы диапазона L и U должны быть целыми числами.' });
    }

    if (L > U) {
        return res.status(400).json({ error: 'Нижняя граница L не может быть больше верхней границы U.' });
    }

    let sum = 0;
    let product = 1;

    for (let i = L; i <= U; i++) {
        sum += i;
        product *= i;
    }

    if (!Number.isFinite(product)) {
        return res.status(400).json({ error: 'Слишком большой диапазон: произведение превышает допустимый предел.' });
    }

    console.log(`Диапазон [${L}; ${U}] -> Сумма: ${sum}, Произведение: ${product}`);

    res.json({
        L,
        U,
        sum,
        product
    });
});

app.listen(PORT, () => {
    console.log(`Сервер запущен: http://localhost:${PORT}`);
});
