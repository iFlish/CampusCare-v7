import User from "../models/User.js";
import ChatLog from "../models/Chatlog.js";

export const getAdminStats = async (req, res) => {
  try {
    console.log("\n📊 Fetching admin statistics...");

    // Get today's date range (midnight to now)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    console.log(`📅 Date range: ${today.toISOString()} to ${tomorrow.toISOString()}`);

    // 1️⃣ Number of users registered today
    const userCount = await User.countDocuments({ 
      createdAt: { $gte: today, $lt: tomorrow } 
    });
    console.log(`👥 Users registered today: ${userCount}`);

    // 2️⃣ Total number of chats in database
    const totalChats = await ChatLog.countDocuments();
    console.log(`💬 Total chats in DB: ${totalChats}`);

    // 3️⃣ Average chatbot response time (if you track responseTime field)
    // Note: You'll need to add responseTime to your ChatLog model if you want this
    const avgResponse = await ChatLog.aggregate([
      { 
        $match: { 
          responseTime: { $exists: true, $ne: null } 
        } 
      },
      { 
        $group: { 
          _id: null, 
          avgResponseTime: { $avg: "$responseTime" } 
        } 
      }
    ]);
    const avgResponseTime = avgResponse[0]?.avgResponseTime || 0;
    console.log(`⚡ Average response time: ${avgResponseTime.toFixed(0)}ms`);

    // 4️⃣ High-risk users list (users with high-risk chats)
    const highRiskChats = await ChatLog.find({ 
      riskLevel: { $in: ["high", "High"] } 
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .select("userId createdAt userMessage");

    console.log(`⚠️  High-risk chats found: ${highRiskChats.length}`);

    // Extract unique user IDs from high-risk chats
    const highRiskUserIds = [...new Set(highRiskChats.map(chat => chat.userId))];
    
    // Try to find matching users in User collection
    // Filter for valid ObjectIDs first
    const validObjectIds = highRiskUserIds.filter(id => {
      return /^[0-9a-fA-F]{24}$/.test(id); // Valid MongoDB ObjectID format
    });

    let highRiskUserList = [];
    
    if (validObjectIds.length > 0) {
      // Get user details for valid ObjectIDs
      const highRiskUsers = await User.find({
        _id: { $in: validObjectIds }
      }).select("email username");

      // Map to email/username list
      highRiskUserList = highRiskUsers.map(user => ({
        email: user.email,
        username: user.username,
        userId: user._id.toString(),
        lastRiskMessage: highRiskChats.find(chat => chat.userId === user._id.toString())?.userMessage?.substring(0, 50) + "..."
      }));
    }

    // For userIds that aren't valid ObjectIDs (like "user123"), just show them as anonymous
    const anonymousUsers = highRiskUserIds
      .filter(id => !validObjectIds.includes(id))
      .map(id => ({
        userId: id,
        email: `Anonymous User (${id})`,
        lastRiskMessage: highRiskChats.find(chat => chat.userId === id)?.userMessage?.substring(0, 50) + "..."
      }));

    // Combine both lists
    const finalHighRiskList = [...highRiskUserList, ...anonymousUsers].slice(0, 10);

    console.log(`🚨 High-risk users to display: ${finalHighRiskList.length}`);

    // 5️⃣ Additional useful stats
    const chatsToday = await ChatLog.countDocuments({
      createdAt: { $gte: today, $lt: tomorrow }
    });

    const totalUsers = await User.countDocuments();

    // Risk level breakdown
    const riskBreakdown = await ChatLog.aggregate([
      {
        $group: {
          _id: "$riskLevel",
          count: { $sum: 1 }
        }
      }
    ]);

    console.log("✅ Stats fetched successfully\n");

    res.status(200).json({
      success: true,
      userCount,
      totalChats,
      avgResponseTime: Math.round(avgResponseTime),
      highRiskUsers: finalHighRiskList,
      // Additional stats
      chatsToday,
      totalUsers,
      riskBreakdown: {
        low: riskBreakdown.find(r => r._id === "low")?.count || 0,
        moderate: riskBreakdown.find(r => r._id === "moderate")?.count || 0,
        high: riskBreakdown.find(r => r._id === "high" || r._id === "High")?.count || 0
      }
    });

  } catch (error) {
    console.error("❌ Error fetching admin stats:", error);
    res.status(500).json({ 
      success: false,
      message: "Failed to fetch admin stats",
      error: error.message 
    });
  }
};