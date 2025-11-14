import { queryGemini } from "../config/geminiClient.js";
import { getRelevantContext } from "../utils/datasetRetrieval.js";
import { evaluateRisk } from "../utils/riskEvaluator.js";
import ChatLog from "../models/Chatlog.js";

export const chatWithBot = async (req, res) => {
  const startTime = Date.now(); // ✅ Track start time
  
  try {
    const { userId, message } = req.body;

    const context = await getRelevantContext(message);
    const responseText = await queryGemini(message, context);
    const riskLevel = evaluateRisk(responseText);
    
    const endTime = Date.now(); // ✅ Track end time
    const responseTime = endTime - startTime; // ✅ Calculate response time

    // ✅ Save chat with response time
    await ChatLog.create({
      userId,
      userMessage: message,
      botResponse: responseText,
      riskLevel,
      responseTime // ✅ Save response time in ms
    });

    console.log(`💾 Chat saved | Risk: ${riskLevel} | Response time: ${responseTime}ms`);

    res.json({
      message: responseText,
      riskLevel,
      flagged: riskLevel === "high",
      responseTime // ✅ Include in response
    });
  } catch (err) {
    const endTime = Date.now();
    const responseTime = endTime - startTime;
    
    console.error("❌ Chat error:", err.message);
    
    res.status(500).json({ 
      error: "Server error", 
      details: err.message,
      responseTime
    });
  }
};