const express = require("express");
const app = express();
const port = 3000;
const cors = require("cors");
require('dotenv').config()
const stripe = require("stripe")(process.env.stripe_sk)

app.use(cors())
app.use(express.json())


const { MongoClient, ServerApiVersion } = require('mongodb');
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
        await client.connect();
        // Send a ping to confirm a successful connection
        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");

        //DB
        const db = client.db("campusCuisine")
        const allMeals = db.collection("allMeals")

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
            const {amount} = req.body;
            try {
                const paymentIntent = await stripe.paymentIntents.create({
                    amount: Math.round(amount * 100),
                    currency: "usd",
                });
                res.send({ clientSecret: paymentIntent.client_secret });
            }
            catch(err) {
                res.send(err)
            }
            
        })

    } finally {
        // Ensures that the client will close when you finish/error
        // await client.close();
    }
}
run().catch(console.dir);


app.listen(port)