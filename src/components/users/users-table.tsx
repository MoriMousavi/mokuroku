"use client";

import { useEffect, useState } from "react";
import type { Messages } from "@/lib/i18n";
import { toPersianDigits } from "@/lib/persian-digits";

type UserRow = {
  UserID: string;
  DisplayName: string;
  Email: string;
  ReputationScore: number;
  Role: string;
};

export function UsersTable({ messages }: { messages: Messages }) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/users");
      const data = (await res.json()) as { users?: UserRow[] };
      if (res.ok) setUsers(data.users ?? []);
      setLoading(false);
    })();
  }, []);

  if (loading) {
    return <p className="book-sheet__status">{messages.bookDetailLoading}</p>;
  }

  if (users.length === 0) {
    return <p className="explore-empty">{messages.usersEmpty}</p>;
  }

  return (
    <div className="tool-panel users-panel">
      <div className="users-table-wrap">
        <table className="users-table">
          <thead>
            <tr>
              <th scope="col">{messages.usersName}</th>
              <th scope="col">{messages.usersEmail}</th>
              <th scope="col">{messages.usersReputation}</th>
              <th scope="col">{messages.usersRole}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.UserID}>
                <td>{user.DisplayName}</td>
                <td lang="en">{user.Email}</td>
                <td>{toPersianDigits(String(user.ReputationScore))}</td>
                <td lang="en">{user.Role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}