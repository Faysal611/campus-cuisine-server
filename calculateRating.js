const calculateRating = async (mealId) => {
    const res = await fetch(`http://localhost:3000/reviews/${mealId}`, {
        method: "GET",
        headers: {
            'Content-Type': 'application/json'
        }
    })
    const data = await res.json();

    let sum = 0;

    data.forEach(element => {
        sum += element.star
    });

    return (sum / data.length * 1.0)
}

module.exports = { calculateRating };