const puppeteer = require('puppeteer');
const express = require('express');
const app = express();
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const mongoose = require("mongoose");

var barcodeSchema = new mongoose.Schema({
    Name: String,
    MRP: Number,
    EAN: Number,
    productLink: String
});

var EANCODE_DB = mongoose.model('EANCODE_DB', barcodeSchema);

function extractColumnData(csvFilePath, columnName) {
    return new Promise((resolve, reject) => {
        const columnData = [];

        fs.createReadStream(path.resolve(csvFilePath))
            .pipe(csv())
            .on('headers', (headers) => {
                console.log('CSV Headers:', headers);
            })
            .on('data', (row) => {
                if (row[columnName] !== undefined) {
                    columnData.push(row[columnName]);
                }
            })
            .on('end', () => {
                console.log('CSV file successfully processed');
                resolve(columnData);
            })
            .on('error', (error) => {
                reject(error);
            });
    });
}

async function scrape(dataArray) {
    let scrapedData = [];

    const browser = await puppeteer.launch({
        headless: false,
        args: ['--start-maximized']
    });

    const page = await browser.newPage();
    await page.setViewport({
        width: 1080,
        height: 1024
    });

    for (let i = 1; i < dataArray.length; i++) { // Limiting to 5 for testing
        try {
            console.log(`Navigating to ${dataArray[i]}`);
            await page.goto(dataArray[i], {
                waitUntil: 'networkidle2'
            });
            console.log(i)
            const elements = await page.$$('.min-h-16');
            if (elements.length > 0) {
                for (let j = 0; j < elements.length; j++) {
                    await elements[j].click();

                    // Wait for 1 second after each click
                    await new Promise(r => setTimeout(r, 150));

                    const data = await page.evaluate((url) => {
                        // Select the EAN code element
                        const eanElement = document.querySelectorAll(".MoreDetails___StyledDiv-sc-1h9rbjh-0");
                        
                        // Select the price element and parse it to float, removing commas if present
                        const price = parseFloat(document.querySelector(".mb-1").innerText.split("₹")[1]);
                    
                        if (eanElement.length > 0 && !isNaN(price)) {
                            // Extract the EAN code
                            const eanCode = parseInt(eanElement[eanElement.length - 1].innerText.split("EAN Code: ")[1]?.split("\n")[0]);
                    
                            if (!isNaN(eanCode)) {
                                // Return the required data object
                                return {
                                    Name: document.querySelector(".Description___StyledH-sc-82a36a-2").innerText,
                                    MRP: price,
                                    EAN: eanCode,
                                    productLink: url
                                };
                            }
                        }
                    
                        // Return null if conditions are not met
                        return null;
                    }, dataArray[i]);

                    if (data) {
                        console.log("Scraped data:", data);
                        scrapedData.push(data);

                        // Save to database
                        var new_EAN = new EANCODE_DB(data);
                        await new_EAN.save().then(savedEAN => {
                            console.log("Saved to database:", savedEAN);
                        }).catch(err => {
                            console.error("Error saving to database:", err);
                        });
                    }
                }
            } else {
                await new Promise(r => setTimeout(r, 150));

                const data = await page.evaluate((url) => {
                    const eanElement = document.querySelectorAll(".MoreDetails___StyledDiv-sc-1h9rbjh-0");
                        
                        // Select the price element and parse it to float, removing commas if present
                        const price = parseFloat(document.querySelector(".mb-1").innerText.split("₹")[1]);
                    
                        if (eanElement.length > 0 && !isNaN(price)) {
                            // Extract the EAN code
                            const eanCode = parseInt(eanElement[eanElement.length - 1].innerText.split("EAN Code: ")[1]?.split("\n")[0]);
                    
                            if (!isNaN(eanCode)) {
                                // Return the required data object
                                return {
                                    Name: document.querySelector(".Description___StyledH-sc-82a36a-2").innerText,
                                    MRP: price,
                                    EAN: eanCode,
                                    productLink: url
                                };
                            }
                        }
                    
                        // Return null if conditions are not met
                        return null;
                }, dataArray[i]);

                if (data) {
                    console.log("Scraped data:", data);
                    scrapedData.push(data);

                    // Save to database
                    var new_EAN = new EANCODE_DB(data);
                    await new_EAN.save().then(savedEAN => {
                        console.log("Saved to database:", savedEAN);
                    }).catch(err => {
                        console.error("Error saving to database:", err);
                    });
                }
            }

        } catch (error) {
            console.error(`Error scraping ${dataArray[i]}:`, error);
        }
    }

    await browser.close();
    return scrapedData;
}


const csvFilePath = 'unique_name_bigbasket_products.csv'; // Replace with your CSV file path
const columnName = 'productLink'; // Replace with your column name

app.get("/", async (req, res) => {
    try {
        const columnData = await extractColumnData(csvFilePath, columnName);
        const scrapedData = await scrape(columnData);
        res.send(scrapedData);
    } catch (error) {
        console.error("Error in / route:", error);
        res.status(500).send({
            error: 'An error occurred while processing the CSV file'
        });
    }
});

const uri = 'mongodb+srv://walkupwagon:walkup_up_wagon%40MK123@cluster0.uc34gsl.mongodb.net/SK?retryWrites=true&w=majority';

mongoose.connect(uri, {
    useNewUrlParser: true,
    useUnifiedTopology: true
}).then(() => {
    console.log('Database connected!!!!');
}).catch(err => {
    console.error('Database connection error:', err);
});

app.listen(8000, () => {
    console.log("Server running at http://localhost:8000");
});