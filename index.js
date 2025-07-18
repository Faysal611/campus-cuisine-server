require('dotenv').config()
const express = require("express");
const app = express();
const port = 3000;
const cors = require("cors");
const stripe = require("stripe")(process.env.stripe_sk)
// const serverless = require("serverless-http");
const { calculateRating } = require('./calculateRating');

app.use(cors({
    origin: [
        "https://wonderful-mandazi-cdc2fe.netlify.app",

    ],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true
}));
app.use(express.json())


const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

const uri = `mongodb+srv://${process.env.db_username}:${process.env.db_password}@cluster0.i3f01xk.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        // Connect the client to the server	(optional starting in v4.7)
        // await client.connect();
        // Send a ping to confirm a successful connection
        // await client.db("admin").command({ ping: 1 });
        // console.log("Pinged your deployment. You successfully connected to MongoDB!");

        //DB
        const db = client.db("campusCuisine")
        const allMeals = db.collection("allMeals")
        const users = db.collection("users")
        const allReviews = db.collection("allReviews")
        const likedMealUsers = db.collection("likedMealUsers")
        const mealRequest = db.collection("mealRequest")
        const allUpcoming = db.collection("allUpcoming")
        const paymentHistory = db.collection("paymentHistory")

        app.get("/", (req, res) => {
            res.send("let tripti cook")
        })

        //Add meal
        app.post("/addMeal", async (req, res) => {
            try {
                const mealData = req.body;
                const response = await allMeals.insertOne(mealData);
                res.send(response)
            } catch (err) {
                res.send(err)
            }
        })

        //tab meals
        app.get("/tabMeals/:tabText", async (req, res) => {
            const { tabText } = req.params;
            try {
                if (tabText !== "All Meals") {
                    const data = await allMeals.find({ "category": tabText.toLowerCase() }).limit(3).toArray();
                    res.send(data)
                } else {
                    const data = await allMeals.find().toArray();
                    res.send(data)
                }
            } catch (err) {
                res.send(err)
            }
        })

        //payment
        app.post("/create-payment-intent", async (req, res) => {
            const { amount } = req.body;
            try {
                const paymentIntent = await stripe.paymentIntents.create({
                    amount: Math.round(amount * 100),
                    currency: "usd",
                });
                res.send({ clientSecret: paymentIntent.client_secret });
            }
            catch (err) {
                // console.error("Stripe error:", err.message);
                res.status(500).json({ error: err.message });
            }


        })

        //All meals
        app.post("/allMeals", async (req, res) => {
            const filterObj = req.body;
            const page = filterObj.page;
            const limit = filterObj.limit;
            let hasMore = true;

            const query = {};

            // Price filtering
            if (filterObj.min !== null || filterObj.max !== null) {
                query.price = {};
                if (filterObj.min !== null) query.price.$gte = filterObj.min;
                if (filterObj.max !== null) query.price.$lte = filterObj.max;
            }

            // Get meals from DB with MongoDB query (initially, only price filter is applied here)
            let data = await allMeals.find(query).toArray();

            // Category filtering (done in JS)
            const selectedCategories = Object.keys(filterObj.categoryChecked).filter(
                cat => filterObj.categoryChecked[cat]
            );
            if (selectedCategories.length > 0) {
                data = data.filter(meal => selectedCategories.includes(meal.category));
            }

            // Search filtering (done in JS)
            if (filterObj.searchText && filterObj.searchText.trim() !== "") {
                const keywords = filterObj.searchText.toLowerCase().split(" ");
                data = data.filter(meal => {
                    const title = meal.title.toLowerCase();
                    return keywords.some(word => title.includes(word));
                });
            }

            // Paginate results manually
            const start = (page - 1) * limit;
            const end = page * limit;
            const paginatedData = data.slice(start, end);

            // Calculate hasMore
            if (end >= data.length) {
                hasMore = false;
            }

            res.send({ data: paginatedData, hasMore });
        });


        //single meal
        app.get("/meal/:id", async (req, res) => {
            const id = req.params.id;

            const data = await allMeals.findOne({ _id: new ObjectId(id) })
            res.send(data)
        })

        //increase like count
        app.patch("/meal/like", async (req, res) => {
            const { email, id } = req.query;

            await allMeals.updateOne(
                {
                    _id: new ObjectId(id)
                },
                {
                    $inc: { like: 1 }
                }
            )

            const mealData = await allMeals.findOne({ _id: new ObjectId(id) })
            const updatedArr = [...mealData.likedUsers, email]

            const data = await allMeals.updateOne(
                { _id: new ObjectId(id) },
                {
                    $set: {
                        likedUsers: updatedArr
                    }
                }
            )

            res.send(data)
        })

        //add review
        app.post("/review", async (req, res) => {
            const review = req.body;
            const mealId = review.mealId;
            const data = await allReviews.insertOne(review)
            const rating = await calculateRating(mealId)
            await allMeals.updateOne(
                { _id: new ObjectId(mealId) },
                { $set: { rating } }
            )
            res.send(data)
        })

        //get review
        app.get("/reviews/:mealId", async (req, res) => {
            const mealId = req.params.mealId;

            const data = await allReviews.find({ mealId }).toArray()
            res.send(data)
        })

        //create user
        app.post("/createUser", async (req, res) => {
            const user = req.body;
            const data = await users.insertOne(user)

        })

        //update badge
        app.patch("/updateBadge", async (req, res) => {
            const { badge, email } = req.query;

            const data =await users.updateOne(
                { email },
                { $set: { badge } }
            )
            res.send(data)
        })

        //get user
        app.get("/getUser", async (req, res) => {
            const email = req.query.email;
            const data = await users.findOne({ email })
            res.send(data)
        })

        //store meal request
        app.post("/mealRequest", async (req, res) => {
            const mealReq = req.body;
            const data = await mealRequest.insertOne(mealReq)
            res.send(data)
        })

        //get requested meal data
        app.get("/get-reqested-meals/:email", async (req, res) => {
            const email = req.params.email;
            const mealRequests = await mealRequest.find({ userEmail: email }).toArray();
            const allMealData = await Promise.all(
                mealRequests.map(async (meal) => {
                    if(meal.status === "served") return null;
                    return await allMeals.findOne({ _id: new ObjectId(meal.mealId) })
                })
            )
            const filteredMeals = allMealData.filter(Boolean);
            res.send(filteredMeals)
        })

        //delete requested
        app.delete("/deleteReq/:mealId", async(req, res) => {
            const mealId = req.params.mealId;
            const data = await mealRequest.deleteOne({mealId})
            res.send(data)
        })

        //get all meals sorted by likes and rating
        app.get("/getSortedMeal/:type", async(req, res) => {
            const type = req.params.type
            if(type === "like") {
                const data = await allMeals.find().sort({like: -1}).toArray();
                res.send(data)
            } else {
                const data = await allMeals.find().sort({ rating: -1 }).toArray();
                res.send(data)
            }
        })

        //delete meal
        app.delete(`/mealDelete/:mealId`, async (req, res) => {
            const mealId = req.params.mealId;
            const data = await allMeals.deleteOne({_id: new ObjectId(mealId)})
            res.send(data)
        })

        //get all review by email
        app.get(`/allReviews/:email`, async(req, res) => {
            const email = req.params.email;
            const reviews = await allReviews.find({userEmail: email}).toArray();
            const reviewsObj = await Promise.all(
                reviews.map(async(review) => {
                    const meal = await allMeals.findOne({_id: new ObjectId(review.mealId)})
                    delete meal._id;
                    return {...review, ...meal}
                })
            )
            res.send(reviewsObj)
        })

        //delete review
        app.delete("/delete-review/:id", async (req, res) => {
            const id = req.params.id;
            const data = await allReviews.deleteOne({_id: new ObjectId(id)})
            res.send(data)
        })

        //edit review
        app.post("/edit-review/:id", async(req, res) => {
            const review = req.body;
            const reviewId = req.params.id;
            const data = await allReviews.updateOne({_id: new ObjectId(reviewId)}, {
                $set: {
                    ...review
                }
            })
            res.send(data)
        })

        //get all reviews
        app.get("/allReviews", async(req, res) => {
            const reviews = await allReviews.find().toArray();
            const reviewsObj = await Promise.all(reviews.map( async (review) => {
                const meal = await allMeals.findOne({ _id: new ObjectId(review.mealId) })
                delete meal._id;
                return {...review, ...meal}
            }) )


            res.send(reviewsObj)
        })

        //get all requested meal data
        app.get("/requested-meals", async(req, res) => {
            const allReq = await mealRequest.find().toArray();
            const reqMealData = await Promise.all(allReq.map(async(req) => {
                const mealData = await allMeals.findOne({_id: new ObjectId(req.mealId)})
                return {req, mealData}
            }))

            res.send(reqMealData)
        })

        //change status of req meal
        app.post("/change-status", async(req, res) => {
            const {reqId} = req.body
            const data = await mealRequest.updateOne({_id: new ObjectId(reqId)}, {
                $set: { status: "delivered "}
            })
            res.send(data)
        })

        //get meal count
        app.get("/get-meal-count/:email", async (req, res) => {
            const email = req.params.email;
            const data = (await allMeals.find({email}).toArray()).length
            res.send(data)
        })

        //add upcoming
        app.post("/addupcoming", async(req, res) => {
            const meal = req.body;
            const data = await allUpcoming.insertOne(meal);
            res.send(data);
        })

        //get all upcoming
        app.get("/getUpcoming", async(req, res) => {
            const data = await allUpcoming.find().toArray();
            res.send(data) 
        })

        //publish meal
        app.post("/publish", async(req, res) => {
            const meal = req.body;
            await allUpcoming.deleteOne({_id: new ObjectId(meal._id)})
            delete meal._id;
            const data = await allMeals.insertOne(meal);
            res.send(data)
        })

        //save payment history
        app.post("/paymentHistory", async(req, res) => {
            const history = req.body;
            const data = await paymentHistory.insertOne(history);
            res.send(data)
        })

        //get payment history
        app.get("/paymentHistory/:email", async(req, res) => {
            const email = req.params.email;
            const data = await paymentHistory.find({email}).toArray()
            res.send(data)
        })

        //get all users
        app.post("/getUser", async(req, res) => {
            const filter = req.body;
            if(filter.text === "hi") {
                const data = await users.find().toArray()
                res.send(data)
            } else {
                const data = await users.find({[filter.type]: filter.text}).toArray()
                res.send(data)
            }
        })

        //make admin
        app.patch("/makeAdmin/:email", async(req, res) => {
            const email = req.params.email;
            const data = await users.updateOne({email}, {
                $set: {role: "admin"}
            })

            res.send(data)
        })


        //increase like for upcoming meal
        app.patch("/upcomingMeal/like", async (req, res) => {
            const { email, id } = req.query;

            await allUpcoming.updateOne(
                {
                    _id: new ObjectId(id)
                },
                {
                    $inc: { like: 1 }
                }
            )

            const mealData = await allUpcoming.findOne({ _id: new ObjectId(id) })
            const updatedArr = [...mealData.likedUsers, email]

            const data = await allUpcoming.updateOne(
                { _id: new ObjectId(id) },
                {
                    $set: {
                        likedUsers: updatedArr
                    }
                }
            )
            res.send(data)
        })

        //get one upcoming meal
        app.get("/upcomingMeal/:id", async(req, res) => {
            const id = req.params.id;
            const data = await allUpcoming.findOne({_id: new ObjectId(id)})
            res.send(data)
        })

    } finally {
        // Ensures that the client will close when you finish/error
        // await client.close();
    }
}
run().catch(console.dir);

// module.exports.handler = serverless(app);
app.listen(port)