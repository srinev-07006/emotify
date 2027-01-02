import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Result from "./Result";
import * as dataService from "../services/dataService";

jest.mock("../services/dataService", () => ({
  getFeedback: jest.fn(),
  saveFeedback: jest.fn(),
  getPlaylists: jest.fn(),
  createPlaylist: jest.fn(),
  addSongToPlaylist: jest.fn(),
}));

describe("Result playlist creation", () => {
  beforeEach(() => {
    dataService.getFeedback.mockResolvedValue([]);
    dataService.saveFeedback.mockResolvedValue();
    dataService.getPlaylists.mockResolvedValue([]);
    dataService.createPlaylist.mockResolvedValue({ id: "pl-1", name: "Roadtrip" });
    dataService.addSongToPlaylist.mockResolvedValue({ id: "song-1" });
    window.alert = jest.fn();
  });

  test("allows creating a new playlist directly from the song list", async () => {
    const mockResult = {
      dominant: "happy",
      mode: "match",
      genre: "all",
      language: "all",
      breakdown: [
        {
          emotion: "happy",
          percentage: 92,
          songs: [
            {
              title: "Sunshine Groove",
              artist: "Test Artist",
              album: "Summer",
              previewUrl: "https://example.com/preview.m4a",
            },
          ],
        },
      ],
    };

    render(
      <Result
        result={mockResult}
        navigate={jest.fn()}
        currentTrack={null}
        isPlaying={false}
        onPlayTrack={jest.fn()}
      />
    );

    const addButtons = screen.getAllByTitle("Add to playlist");
    fireEvent.click(addButtons[0]);

    const input = await screen.findByLabelText("New playlist name");
    fireEvent.change(input, { target: { value: "Roadtrip" } });

    const createBtn = screen.getByRole("button", { name: "+ Create" });
    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(dataService.createPlaylist).toHaveBeenCalledWith("Roadtrip");
      expect(dataService.addSongToPlaylist).toHaveBeenCalledWith(
        "pl-1",
        expect.objectContaining({ title: "Sunshine Groove" })
      );
    });
  });
});
