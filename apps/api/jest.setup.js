process.env.DATABASE_URL ||= "postgresql://forum:forum_dev_only@localhost:5432/expense_tracker";
process.env.JWT_SECRET ||= "development-only-secret-change-me-very-long";
process.env.NODE_ENV = "test";
